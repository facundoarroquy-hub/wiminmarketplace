import type { FastifyInstance } from "fastify";
import { and, asc, count, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { companyCategories, marketCategories } from "../db/schema";
import { audit } from "../lib/audit";
import { conflict, notFound } from "../lib/errors";
import { requireRole } from "../plugins/auth";
import { uuidParam } from "./validation";

/** "Electro & Hogar" → "electro-hogar". Es la clave que matchea con la columna del Excel. */
export const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const categoryInput = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().max(80).optional(),
  description: z.string().trim().max(300).optional().nullable(),
});

const publicCategory = {
  id: marketCategories.id,
  slug: marketCategories.slug,
  name: marketCategories.name,
  description: marketCategories.description,
  active: marketCategories.active,
  createdAt: marketCategories.createdAt,
};

async function ensureSlugFree(slug: string, exceptId?: string) {
  const [dup] = await db
    .select({ name: marketCategories.name })
    .from(marketCategories)
    .where(exceptId ? and(eq(marketCategories.slug, slug), ne(marketCategories.id, exceptId)) : eq(marketCategories.slug, slug))
    .limit(1);
  if (dup) throw conflict(`Ya existe la categoría "${dup.name}" con el identificador "${slug}". Usá otro nombre o identificador.`, "CATEGORY_EXISTS", "slug");
}

export async function categoryRoutes(app: FastifyInstance) {
  const staff = requireRole("superadmin", "asesor");

  app.get("/categories", { preHandler: staff }, async () => {
    const rows = await db
      .select({ ...publicCategory, companyCount: count(companyCategories.companyId) })
      .from(marketCategories)
      .leftJoin(companyCategories, eq(companyCategories.categoryId, marketCategories.id))
      .groupBy(marketCategories.id)
      .orderBy(asc(marketCategories.name));
    return { categories: rows };
  });

  app.post("/categories", { preHandler: staff }, async (req, reply) => {
    const input = categoryInput.parse(req.body);
    const slug = slugify(input.slug || input.name);
    if (!slug) throw conflict("El nombre tiene que tener al menos una letra o número.", "CATEGORY_SLUG_EMPTY", "name");
    await ensureSlugFree(slug);
    const [category] = await db.insert(marketCategories).values({ name: input.name, slug, description: input.description ?? null }).returning(publicCategory);
    await audit(req, { action: "category.created", entityType: "category", entityId: category!.id, after: category });
    reply.code(201);
    return { category };
  });

  app.patch("/categories/:id", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const input = categoryInput.partial().extend({ active: z.boolean().optional() }).parse(req.body);
    const [current] = await db.select(publicCategory).from(marketCategories).where(eq(marketCategories.id, id)).limit(1);
    if (!current) throw notFound("Esa categoría no existe. Recargá la página.", "CATEGORY_NOT_FOUND");

    const changes: Partial<typeof marketCategories.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) changes.name = input.name;
    if (input.description !== undefined) changes.description = input.description;
    if (input.active !== undefined) changes.active = input.active;
    if (input.slug !== undefined) {
      const slug = slugify(input.slug);
      if (!slug) throw conflict("El identificador tiene que tener al menos una letra o número.", "CATEGORY_SLUG_EMPTY", "slug");
      await ensureSlugFree(slug, id);
      changes.slug = slug;
    }
    const [category] = await db.update(marketCategories).set(changes).where(eq(marketCategories.id, id)).returning(publicCategory);
    await audit(req, { action: "category.updated", entityType: "category", entityId: id, before: current, after: category });
    return { category };
  });
}
