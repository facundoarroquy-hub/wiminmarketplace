import type { FastifyInstance } from "fastify";
import { and, asc, count, desc, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { companies, companyCategories, invitations, marketCategories, users } from "../db/schema";
import { audit } from "../lib/audit";
import { badRequest, conflict, notFound } from "../lib/errors";
import { requireRole } from "../plugins/auth";
import { uuidParam } from "./validation";

const nameSchema = z.string().trim().min(2).max(120);

async function ensureNameFree(name: string, exceptId?: string) {
  const same = sql`lower(${companies.name}) = lower(${name})`;
  const [dup] = await db.select({ id: companies.id }).from(companies).where(exceptId ? and(same, ne(companies.id, exceptId)) : same).limit(1);
  if (dup) throw conflict(`Ya existe una empresa llamada "${name}". Usá otro nombre o buscala en el listado.`, "COMPANY_EXISTS", "name");
}

async function loadCompany(id: string) {
  const [company] = await db.select().from(companies).where(eq(companies.id, id)).limit(1);
  if (!company) throw notFound("Esa empresa no existe. Puede que la lista esté desactualizada: recargá la página.", "COMPANY_NOT_FOUND");
  return company;
}

export async function companyRoutes(app: FastifyInstance) {
  const staff = requireRole("superadmin", "asesor");

  app.get("/companies", { preHandler: staff }, async () => {
    const categoryCount = db
      .select({ companyId: companyCategories.companyId, n: count().as("n") })
      .from(companyCategories)
      .groupBy(companyCategories.companyId)
      .as("cc");
    const rows = await db
      .select({
        id: companies.id,
        name: companies.name,
        active: companies.active,
        createdAt: companies.createdAt,
        userCount: count(users.id),
        categoryCount: sql<number>`coalesce(max(${categoryCount.n}), 0)`.mapWith(Number),
      })
      .from(companies)
      .leftJoin(users, eq(users.companyId, companies.id))
      .leftJoin(categoryCount, eq(categoryCount.companyId, companies.id))
      .groupBy(companies.id)
      .orderBy(asc(companies.name));
    return { companies: rows };
  });

  app.post("/companies", { preHandler: staff }, async (req, reply) => {
    const { name } = z.object({ name: nameSchema }).parse(req.body);
    await ensureNameFree(name);
    const [company] = await db.insert(companies).values({ name, createdBy: req.user!.id }).returning();
    await audit(req, { action: "company.created", entityType: "company", entityId: company!.id, after: { name } });
    reply.code(201);
    return { company };
  });

  /** Detalle: datos, usuarios, categorías habilitadas e invitaciones pendientes. */
  app.get("/companies/:id", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const company = await loadCompany(id);
    const [members, categories, pending] = await Promise.all([
      db
        .select({ id: users.id, email: users.email, name: users.name, status: users.status, lastLoginAt: users.lastLoginAt, createdAt: users.createdAt })
        .from(users)
        .where(eq(users.companyId, id))
        .orderBy(asc(users.email)),
      db
        .select({ id: marketCategories.id, name: marketCategories.name, slug: marketCategories.slug, active: marketCategories.active, enabledAt: companyCategories.enabledAt, enabledByEmail: users.email })
        .from(companyCategories)
        .innerJoin(marketCategories, eq(marketCategories.id, companyCategories.categoryId))
        .leftJoin(users, eq(users.id, companyCategories.enabledBy))
        .where(eq(companyCategories.companyId, id))
        .orderBy(asc(marketCategories.name)),
      db
        .select({ id: invitations.id, email: invitations.email, expiresAt: invitations.expiresAt, createdAt: invitations.createdAt })
        .from(invitations)
        .where(and(eq(invitations.companyId, id), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
        .orderBy(desc(invitations.createdAt)),
    ]);
    return { company, users: members, categories, invitations: pending };
  });

  /** Renombrar o activar/desactivar. Desactivada: sus clientes no pueden entrar. */
  app.patch("/companies/:id", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const input = z.object({ name: nameSchema.optional(), active: z.boolean().optional() }).parse(req.body);
    if (input.name === undefined && input.active === undefined) throw badRequest("No mandaste ningún cambio.", "NO_CHANGES");
    const current = await loadCompany(id);
    if (input.name !== undefined && input.name !== current.name) await ensureNameFree(input.name, id);

    const [company] = await db
      .update(companies)
      .set({ ...(input.name !== undefined && { name: input.name }), ...(input.active !== undefined && { active: input.active }), updatedAt: new Date() })
      .where(eq(companies.id, id))
      .returning();

    // No hace falta cerrar sesiones: mientras la empresa esté desactivada, cada request de sus
    // clientes se rechaza con COMPANY_INACTIVE (ver plugins/auth.ts) y el motivo les queda claro.
    const action = input.active === false && current.active ? "company.disabled" : input.active === true && !current.active ? "company.enabled" : "company.updated";
    await audit(req, { action, entityType: "company", entityId: id, before: { name: current.name, active: current.active }, after: { name: company!.name, active: company!.active } });
    return { company };
  });

  /** Define la lista completa de categorías habilitadas para la empresa. */
  app.put("/companies/:id/categories", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const { categoryIds } = z.object({ categoryIds: z.array(z.string().uuid()).max(500) }).parse(req.body);
    await loadCompany(id);
    const wanted = [...new Set(categoryIds)];

    const current = await db.select({ categoryId: companyCategories.categoryId }).from(companyCategories).where(eq(companyCategories.companyId, id));
    const currentIds = new Set(current.map((c) => c.categoryId));
    const toAdd = wanted.filter((c) => !currentIds.has(c));
    const toRemove = [...currentIds].filter((c) => !wanted.includes(c));

    if (toAdd.length) {
      const found = await db.select({ id: marketCategories.id, name: marketCategories.name, active: marketCategories.active }).from(marketCategories).where(inArray(marketCategories.id, toAdd));
      const missing = toAdd.length - found.length;
      if (missing) throw badRequest(`${missing === 1 ? "Una de las categorías elegidas ya no existe" : `${missing} de las categorías elegidas ya no existen`}. Recargá la página y volvé a elegir.`, "CATEGORY_NOT_FOUND");
      const inactive = found.filter((c) => !c.active).map((c) => c.name);
      if (inactive.length) throw badRequest(`No se pueden habilitar categorías inactivas: ${inactive.join(", ")}. Activalas primero en Categorías.`, "CATEGORY_INACTIVE");
    }

    await db.transaction(async (tx) => {
      if (toRemove.length) await tx.delete(companyCategories).where(and(eq(companyCategories.companyId, id), inArray(companyCategories.categoryId, toRemove)));
      if (toAdd.length) await tx.insert(companyCategories).values(toAdd.map((categoryId) => ({ companyId: id, categoryId, enabledBy: req.user!.id })));
    });

    if (toAdd.length || toRemove.length)
      await audit(req, { action: "company.categories_changed", entityType: "company", entityId: id, before: { categoryIds: [...currentIds] }, after: { categoryIds: wanted, added: toAdd, removed: toRemove } });
    return { ok: true, added: toAdd.length, removed: toRemove.length };
  });
}
