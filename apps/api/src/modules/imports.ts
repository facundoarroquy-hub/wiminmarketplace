/**
 * Carga de Excels de Virtual Seller.
 *
 * - POST /ingest/excel: lo usa Make. Se autentica con el header x-api-key (INGEST_API_KEY).
 *   Acepta multipart/form-data (campo "file") o el archivo crudo (application/octet-stream)
 *   con el nombre en el header x-file-name.
 * - POST /imports: subida manual desde el panel (superadmin y asesores).
 * - GET /imports: historial de cargas.
 *
 * Un Excel = una categoría + un mes. Si viene bien, reemplaza los datos de esa categoría en ese
 * mes (y solo esos). Si viene mal, no se toca nada y la carga queda registrada con el motivo.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import multipart from "@fastify/multipart";
import { timingSafeEqual, createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../db/client";
import { importBatches, marketCategories, marketRankings, marketSummaries, users } from "../db/schema";
import { env } from "../env";
import { audit } from "../lib/audit";
import { parseWorkbook } from "../lib/excel";
import { badRequest, unauthorized } from "../lib/errors";
import { requireRole } from "../plugins/auth";
import { slugify } from "./categories";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const XLSX_TYPES = ["application/octet-stream", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];

function apiKeyOk(given: unknown) {
  if (typeof given !== "string" || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(env.INGEST_API_KEY).digest();
  return timingSafeEqual(a, b);
}

/** Saca el archivo de la request, venga como multipart o crudo. */
async function readUpload(req: FastifyRequest): Promise<{ buffer: Buffer; fileName: string | null }> {
  if (req.isMultipart()) {
    const part = await req.file({ limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
    if (!part) throw badRequest('No llegó ningún archivo. Mandá el Excel en el campo "file".', "FILE_MISSING");
    const buffer = await part.toBuffer();
    return { buffer, fileName: part.filename || null };
  }
  if (Buffer.isBuffer(req.body) && req.body.length) {
    const header = req.headers["x-file-name"];
    const fileName = typeof header === "string" ? decodeURIComponent(header) : null;
    return { buffer: req.body, fileName };
  }
  throw badRequest('No llegó ningún archivo. Mandá el Excel como multipart/form-data en el campo "file".', "FILE_MISSING");
}

/**
 * "VirtualSeller.Analytics_Jardin_y_Aire_Libre_2026-12_ranking.xlsx" → { "Jardin y Aire Libre", "2026-12-01" }.
 * Si el nombre no sigue ese formato devuelve null
 * y se usa lo que dice adentro del Excel (fila 1 de cada hoja).
 */
export function parseFileName(fileName: string | null) {
  if (!fileName) return null;
  // Lo que está antes de "_AAAA-MM", sin el prefijo "VirtualSeller.Analytics_" (o cualquier prefijo con punto).
  const m = fileName.replace(/\.xlsx$/i, "").replace(/^[^_]*\.[^_]*_/, "").match(/^(.+?)_(\d{4})-(\d{1,2})(?:_|$)/);
  if (!m) return null;
  const month = Number(m[3]);
  if (month < 1 || month > 12) return null;
  const categoryLabel = m[1]!.replace(/_+/g, " ").trim();
  return categoryLabel ? { categoryLabel, period: `${m[2]}-${String(month).padStart(2, "0")}-01` } : null;
}

export type ImportResult = {
  id: string;
  status: "completed" | "failed";
  category: string | null;
  period: string | null;
  rowsInserted: number;
  errors: string[];
  warnings: string[];
};

/** Lee, valida y guarda un Excel. Devuelve el resultado; nunca deja datos a medias. */
export async function importWorkbook(
  req: FastifyRequest,
  input: { buffer: Buffer; fileName: string | null; source: "make" | "manual"; uploadedBy: string | null },
): Promise<ImportResult> {
  const batch = (
    await db
      .insert(importBatches)
      .values({ fileName: input.fileName, source: input.source, uploadedBy: input.uploadedBy })
      .returning({ id: importBatches.id })
  )[0]!;

  const fail = async (errors: string[], extra: Partial<typeof importBatches.$inferInsert> = {}) => {
    await db.update(importBatches).set({ status: "failed", errors, finishedAt: new Date(), ...extra }).where(eq(importBatches.id, batch.id));
    req.log.warn({ batchId: batch.id, errors }, "import failed");
    return { id: batch.id, status: "failed" as const, category: extra.categoryLabel ?? null, period: extra.period ?? null, rowsInserted: 0, errors, warnings: extra.warnings ?? [] };
  };

  // Sin extensión se acepta (Drive a veces la saca); con otra extensión (.csv, .xls…) no.
  if (input.fileName && /\.[a-z0-9]{2,5}$/i.test(input.fileName) && !/\.xlsx$/i.test(input.fileName)) {
    return fail([`"${input.fileName}" no es un Excel .xlsx. Exportalo como .xlsx y volvé a subirlo.`]);
  }

  const parsed = await parseWorkbook(input.buffer);
  const fromName = parseFileName(input.fileName);
  if (fromName) {
    // El nombre del archivo manda: si adentro dice otra cosa, se frena para no pisar otra categoría.
    if (parsed.categoryLabel && parsed.period && (slugify(parsed.categoryLabel) !== slugify(fromName.categoryLabel) || parsed.period !== fromName.period)) {
      parsed.errors.unshift(
        `El nombre del archivo dice "${fromName.categoryLabel} ${fromName.period.slice(0, 7)}" pero adentro del Excel dice "${parsed.categoryLabel} ${parsed.period.slice(0, 7)}". Corregí uno de los dos y volvé a subirlo.`,
      );
    }
    if (!parsed.categoryLabel || !parsed.period) {
      parsed.categoryLabel = fromName.categoryLabel;
      parsed.period = fromName.period;
      parsed.errors = parsed.errors.filter((e) => !/fila 1|categoría ni el mes/.test(e));
    }
  }
  const meta = { categoryLabel: parsed.categoryLabel, period: parsed.period, rowsReceived: parsed.rowsReceived, warnings: parsed.warnings };
  if (parsed.errors.length || !parsed.categoryLabel || !parsed.period) {
    return fail(parsed.errors.length ? parsed.errors : ["No pudimos leer la categoría y el mes del archivo."], meta);
  }

  const slug = slugify(parsed.categoryLabel);
  if (!slug) return fail([`La categoría "${parsed.categoryLabel}" no tiene letras ni números.`], meta);

  try {
    const result = await db.transaction(async (tx) => {
      // Si la categoría no existe se crea sola; después se habilita a las empresas.
      await tx.insert(marketCategories).values({ slug, name: parsed.categoryLabel! }).onConflictDoNothing();
      const category = (await tx.select({ id: marketCategories.id, name: marketCategories.name }).from(marketCategories).where(eq(marketCategories.slug, slug)))[0]!;

      // Dos cargas de la misma categoría y mes a la vez se ordenan una detrás de otra.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${category.id}:${parsed.period}`}))`);

      const scope = (t: typeof marketRankings | typeof marketSummaries) => and(eq(t.categoryId, category.id), eq(t.period, parsed.period!));
      await tx.delete(marketRankings).where(scope(marketRankings));
      await tx.delete(marketSummaries).where(scope(marketSummaries));

      if (parsed.summary) {
        await tx.insert(marketSummaries).values({ categoryId: category.id, period: parsed.period!, importBatchId: batch.id, ...parsed.summary });
      }
      for (let i = 0; i < parsed.rankings.length; i += 500) {
        await tx.insert(marketRankings).values(
          parsed.rankings.slice(i, i + 500).map((r) => ({ ...r, categoryId: category.id, period: parsed.period!, importBatchId: batch.id })),
        );
      }
      await tx
        .update(importBatches)
        .set({ ...meta, status: "completed", categoryId: category.id, rowsInserted: parsed.rankings.length, finishedAt: new Date() })
        .where(eq(importBatches.id, batch.id));
      return category;
    });

    await audit(req, {
      action: "import.completed",
      entityType: "import_batch",
      entityId: batch.id,
      after: { category: result.name, period: parsed.period, rows: parsed.rankings.length, source: input.source, fileName: input.fileName },
      actorId: input.uploadedBy,
    });
    return { id: batch.id, status: "completed", category: result.name, period: parsed.period, rowsInserted: parsed.rankings.length, errors: [], warnings: parsed.warnings };
  } catch (err) {
    req.log.error({ err, batchId: batch.id }, "import write failed");
    return fail([`No se pudieron guardar los datos (error de base de datos). No se modificó nada. Código de la carga: ${batch.id.slice(0, 8)}.`], meta);
  }
}

export async function importRoutes(app: FastifyInstance) {
  await app.register(multipart, { limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5 } });
  app.addContentTypeParser(XLSX_TYPES, { parseAs: "buffer", bodyLimit: MAX_FILE_BYTES }, (_req, body, done) => done(null, body));

  const staff = requireRole("superadmin", "asesor");

  // Make → API
  app.post(
    "/ingest/excel",
    { bodyLimit: MAX_FILE_BYTES, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (req, reply) => {
      if (!apiKeyOk(req.headers["x-api-key"])) {
        throw unauthorized("Falta la clave de carga o es incorrecta. Revisá el header x-api-key en el escenario de Make.", "INGEST_KEY_INVALID");
      }
      const upload = await readUpload(req);
      const result = await importWorkbook(req, { ...upload, source: "make", uploadedBy: null });
      // 422 para que Make marque el escenario con error y se vea el motivo.
      return reply.code(result.status === "completed" ? 200 : 422).send(
        result.status === "completed"
          ? { ok: true, ...result }
          : { ok: false, error: `El Excel no se cargó: ${result.errors[0]}`, code: "IMPORT_FAILED", ...result, requestId: req.id },
      );
    },
  );

  // Subida manual desde el panel
  app.post("/imports", { preHandler: staff, bodyLimit: MAX_FILE_BYTES }, async (req, reply) => {
    const upload = await readUpload(req);
    const result = await importWorkbook(req, { ...upload, source: "manual", uploadedBy: req.user!.id });
    return reply.code(result.status === "completed" ? 201 : 422).send(
      result.status === "completed"
        ? { ok: true, ...result }
        : { ok: false, error: `El Excel no se cargó: ${result.errors[0]}`, code: "IMPORT_FAILED", ...result, requestId: req.id },
    );
  });

  app.get("/imports", { preHandler: staff }, async () => {
    const rows = await db
      .select({
        id: importBatches.id,
        fileName: importBatches.fileName,
        source: importBatches.source,
        status: importBatches.status,
        period: importBatches.period,
        categoryId: importBatches.categoryId,
        category: sql<string | null>`coalesce(${marketCategories.name}, ${importBatches.categoryLabel})`,
        rowsReceived: importBatches.rowsReceived,
        rowsInserted: importBatches.rowsInserted,
        errors: importBatches.errors,
        warnings: importBatches.warnings,
        uploadedBy: users.name,
        createdAt: importBatches.createdAt,
        finishedAt: importBatches.finishedAt,
        // La carga vigente de su categoría y mes es la última completada.
        current: sql<boolean>`${importBatches.status} = 'completed' and not exists (
          select 1 from import_batches b2
          where b2.category_id = ${importBatches.categoryId} and b2.period = ${importBatches.period}
            and b2.status = 'completed' and b2.created_at > ${importBatches.createdAt})`,
      })
      .from(importBatches)
      .leftJoin(marketCategories, eq(marketCategories.id, importBatches.categoryId))
      .leftJoin(users, eq(users.id, importBatches.uploadedBy))
      .orderBy(desc(importBatches.createdAt))
      .limit(200);
    return { imports: rows };
  });
}
