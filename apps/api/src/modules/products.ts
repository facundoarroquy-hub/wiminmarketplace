/**
 * Monitor de precios de Mercado Libre. Ver docs/specs/monitor-precios.md.
 *
 * - Staff: carga y administra los productos de cada empresa.
 * - Cliente: ve los productos activos de su empresa con el último precio.
 * - Make (x-api-key): pide la lista a consultar y devuelve los precios.
 */
import type { FastifyInstance } from "fastify";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { parseMeliUrl, trackedProductSchema } from "@wim/shared";
import { db } from "../db/client";
import { companies, trackedProducts } from "../db/schema";
import { audit } from "../lib/audit";
import { requireIngestKey } from "../lib/api-key";
import { badRequest, conflict, notFound } from "../lib/errors";
import { requireRole } from "../plugins/auth";
import { uuidParam } from "./validation";

const staffColumns = {
  id: trackedProducts.id,
  title: trackedProducts.title,
  url: trackedProducts.url,
  meliId: trackedProducts.meliId,
  meliIdType: trackedProducts.meliIdType,
  active: trackedProducts.active,
  price: trackedProducts.price,
  currency: trackedProducts.currency,
  priceSource: trackedProducts.priceSource,
  status: trackedProducts.status,
  lastError: trackedProducts.lastError,
  checkedAt: trackedProducts.checkedAt,
  createdAt: trackedProducts.createdAt,
};

async function loadCompany(id: string) {
  const [company] = await db.select({ id: companies.id, name: companies.name }).from(companies).where(eq(companies.id, id)).limit(1);
  if (!company) throw notFound("Esa empresa no existe. Puede que la lista esté desactualizada: recargá la página.", "COMPANY_NOT_FOUND");
  return company;
}

async function loadProduct(id: string) {
  const [product] = await db.select().from(trackedProducts).where(eq(trackedProducts.id, id)).limit(1);
  if (!product) throw notFound("Ese producto ya no existe. Puede que otra persona lo haya borrado: recargá la página.", "PRODUCT_NOT_FOUND");
  return product;
}

async function ensureNotRepeated(companyId: string, meliId: string, exceptId?: string) {
  const same = and(eq(trackedProducts.companyId, companyId), eq(trackedProducts.meliId, meliId));
  const [dup] = await db
    .select({ title: trackedProducts.title })
    .from(trackedProducts)
    .where(exceptId ? and(same, ne(trackedProducts.id, exceptId)) : same)
    .limit(1);
  if (dup) throw conflict(`Esa publicación (${meliId}) ya está cargada para esta empresa como "${dup.title}".`, "PRODUCT_EXISTS", "url");
}

/** Resultado que manda Make por cada producto. */
const resultSchema = z.discriminatedUnion("status", [
  z.object({
    productId: z.string().uuid(),
    status: z.literal("ok"),
    price: z.coerce.number().positive("El precio tiene que ser un número mayor a 0."),
    currency: z.string().trim().toUpperCase().length(3).default("ARS"),
    source: z.enum(["test", "meli"]),
  }),
  z.object({
    productId: z.string().uuid(),
    status: z.literal("error"),
    error: z.string().trim().min(1).max(500),
  }),
]);
const batchSchema = z.object({ results: z.array(resultSchema).min(1).max(500) });
/** Make puede mandar un resultado suelto o { results: [...] }. */
const parsePrices = (body: unknown) =>
  body && typeof body === "object" && "results" in body ? batchSchema.safeParse(body) : resultSchema.transform((r) => ({ results: [r] })).safeParse(body);

export async function productRoutes(app: FastifyInstance) {
  const staff = requireRole("superadmin", "asesor");

  // ── Staff ──────────────────────────────────────────────
  app.get("/companies/:id/products", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    await loadCompany(id);
    const products = await db.select(staffColumns).from(trackedProducts).where(eq(trackedProducts.companyId, id)).orderBy(asc(trackedProducts.title));
    return { products };
  });

  app.post("/companies/:id/products", { preHandler: staff }, async (req, reply) => {
    const { id } = uuidParam.parse(req.params);
    const input = trackedProductSchema.parse(req.body);
    await loadCompany(id);
    const parsed = parseMeliUrl(input.url);
    if (!parsed.ok) throw badRequest(parsed.error, "URL_INVALID", "url");
    await ensureNotRepeated(id, parsed.meliId);

    const [product] = await db
      .insert(trackedProducts)
      .values({ companyId: id, title: input.title, url: parsed.url, meliId: parsed.meliId, meliIdType: parsed.meliIdType, createdBy: req.user!.id })
      .returning(staffColumns);
    await audit(req, { action: "product.created", entityType: "tracked_product", entityId: product!.id, after: { companyId: id, title: input.title, meliId: parsed.meliId } });
    reply.code(201);
    return { product };
  });

  app.patch("/products/:id", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const input = z.object({ title: trackedProductSchema.shape.title.optional(), active: z.boolean().optional() }).parse(req.body);
    if (input.title === undefined && input.active === undefined) throw badRequest("No mandaste ningún cambio.", "NO_CHANGES");
    const current = await loadProduct(id);
    const [product] = await db
      .update(trackedProducts)
      .set({ ...(input.title !== undefined && { title: input.title }), ...(input.active !== undefined && { active: input.active }), updatedAt: new Date() })
      .where(eq(trackedProducts.id, id))
      .returning(staffColumns);
    await audit(req, { action: "product.updated", entityType: "tracked_product", entityId: id, before: { title: current.title, active: current.active }, after: input });
    return { product };
  });

  app.delete("/products/:id", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const current = await loadProduct(id);
    await db.delete(trackedProducts).where(eq(trackedProducts.id, id));
    await audit(req, { action: "product.deleted", entityType: "tracked_product", entityId: id, before: { companyId: current.companyId, title: current.title, meliId: current.meliId } });
    return { ok: true };
  });

  // ── Cliente ────────────────────────────────────────────
  app.get("/my/products", { preHandler: requireRole("cliente") }, async (req) => {
    const products = await db
      .select({
        id: trackedProducts.id,
        title: trackedProducts.title,
        url: trackedProducts.url,
        price: trackedProducts.price,
        currency: trackedProducts.currency,
        priceSource: trackedProducts.priceSource,
        checkedAt: trackedProducts.checkedAt,
      })
      .from(trackedProducts)
      .where(and(eq(trackedProducts.companyId, req.user!.companyId!), eq(trackedProducts.active, true)))
      .orderBy(asc(trackedProducts.title));
    return { products };
  });

  // ── Make ───────────────────────────────────────────────
  app.get("/ingest/products", { preHandler: requireIngestKey, config: { rateLimit: { max: 60, timeWindow: "1 minute" } } }, async () => {
    const rows = await db
      .select({
        productId: trackedProducts.id,
        meliId: trackedProducts.meliId,
        meliIdType: trackedProducts.meliIdType,
        url: trackedProducts.url,
        title: trackedProducts.title,
        companyName: companies.name,
      })
      .from(trackedProducts)
      .innerJoin(companies, eq(companies.id, trackedProducts.companyId))
      .where(and(eq(trackedProducts.active, true), eq(companies.active, true)))
      .orderBy(asc(companies.name), asc(trackedProducts.title));
    return { count: rows.length, products: rows };
  });

  app.post("/ingest/prices", { preHandler: requireIngestKey, config: { rateLimit: { max: 120, timeWindow: "1 minute" } } }, async (req, reply) => {
    const parsed = parsePrices(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw badRequest(
        `El resultado que mandó Make no tiene el formato esperado (${issue?.path.join(".") || "cuerpo"}: ${issue?.message}). Revisá el módulo que hace POST /ingest/prices: ver docs/specs/monitor-precios.md.`,
        "PRICES_INVALID",
      );
    }
    const { results } = parsed.data;
    const ids = [...new Set(results.map((r) => r.productId))];
    const existing = await db.select({ id: trackedProducts.id }).from(trackedProducts).where(inArray(trackedProducts.id, ids));
    const known = new Set(existing.map((e) => e.id));
    const now = new Date();

    let updated = 0;
    await db.transaction(async (tx) => {
      for (const r of results) {
        if (!known.has(r.productId)) continue;
        await tx
          .update(trackedProducts)
          .set(
            r.status === "ok"
              ? { price: r.price, currency: r.currency, priceSource: r.source, status: "ok", lastError: null, checkedAt: now }
              : // Un error no borra el último precio bueno: el cliente sigue viendo el anterior.
                { status: "error", lastError: r.error, checkedAt: now },
          )
          .where(eq(trackedProducts.id, r.productId));
        updated++;
      }
    });

    const unknown = ids.filter((id) => !known.has(id));
    // Productos borrados mientras corría Make: no es un error del escenario, solo se informa.
    return reply.send({ ok: true, updated, unknown, ...(unknown.length && { warning: `${unknown.length} producto(s) ya no existen en WIM (se borraron): se ignoraron.` }) });
  });
}


