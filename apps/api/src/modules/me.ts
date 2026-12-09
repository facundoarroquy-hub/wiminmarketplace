import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { db } from "../db/client";
import { companies, companyCategories, marketCategories } from "../db/schema";
import { requireRole } from "../plugins/auth";

/** Lo que ve el cliente sobre su propia empresa. */
export async function meRoutes(app: FastifyInstance) {
  app.get("/me/company", { preHandler: requireRole("cliente") }, async (req) => {
    const companyId = req.user!.companyId!;
    const [company] = await db.select({ id: companies.id, name: companies.name }).from(companies).where(eq(companies.id, companyId)).limit(1);
    const categories = await db
      .select({ id: marketCategories.id, name: marketCategories.name, slug: marketCategories.slug, description: marketCategories.description })
      .from(companyCategories)
      .innerJoin(marketCategories, eq(marketCategories.id, companyCategories.categoryId))
      .where(and(eq(companyCategories.companyId, companyId), eq(marketCategories.active, true)))
      .orderBy(asc(marketCategories.name));
    return { company, categories };
  });
}
