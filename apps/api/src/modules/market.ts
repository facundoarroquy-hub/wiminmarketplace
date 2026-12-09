/**
 * Panel de mercado. Lo usan clientes (solo categorías habilitadas para su empresa y activas)
 * y superadmin/asesores (todas).
 */
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { companyCategories, marketCategories, marketRankings, marketSummaries, rankingTypeEnum } from "../db/schema";
import { forbidden, notFound } from "../lib/errors";
import { requireAuth } from "../plugins/auth";

const periodSchema = z.string().regex(/^\d{4}-\d{2}$/, "El mes tiene que tener formato AAAA-MM.");
const params = z.object({ categoryId: z.uuid(), period: periodSchema });
const rankingParams = params.extend({ type: z.enum(rankingTypeEnum.enumValues) });

/** "2026-12" → "2026-12-01" y el mes anterior "2026-11-01". */
function periodDates(period: string) {
  const [y, m] = period.split("-").map(Number) as [number, number];
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  return { current: `${period}-01`, previous: `${prev}-01` };
}

/** Ids de categorías que puede ver el usuario. null = todas (staff). */
async function visibleCategoryIds(req: FastifyRequest): Promise<string[] | null> {
  const user = req.user!;
  if (user.role !== "cliente") return null;
  const rows = await db
    .select({ id: companyCategories.categoryId })
    .from(companyCategories)
    .innerJoin(marketCategories, eq(marketCategories.id, companyCategories.categoryId))
    .where(and(eq(companyCategories.companyId, user.companyId!), eq(marketCategories.active, true)));
  return rows.map((r) => r.id);
}

async function assertAccess(req: FastifyRequest, categoryId: string) {
  const [category] = await db.select({ id: marketCategories.id, name: marketCategories.name }).from(marketCategories).where(eq(marketCategories.id, categoryId)).limit(1);
  if (!category) throw notFound("Esa categoría no existe o fue eliminada.", "CATEGORY_NOT_FOUND");
  const visible = await visibleCategoryIds(req);
  if (visible && !visible.includes(categoryId)) {
    throw forbidden(`Tu empresa no tiene habilitada la categoría "${category.name}". Si la necesitás, pedíselo a tu asesor.`, "CATEGORY_NOT_ENABLED");
  }
  return category;
}

export async function marketRoutes(app: FastifyInstance) {
  /** Categorías visibles con los meses que tienen datos (el más reciente primero). */
  app.get("/market/categories", { preHandler: requireAuth }, async (req) => {
    const visible = await visibleCategoryIds(req);
    if (visible && visible.length === 0) return { categories: [] };
    const rows = await db
      .select({
        id: marketCategories.id,
        name: marketCategories.name,
        slug: marketCategories.slug,
        description: marketCategories.description,
        periods: sql<string[]>`coalesce(array_agg(to_char(${marketSummaries.period}, 'YYYY-MM') order by ${marketSummaries.period} desc) filter (where ${marketSummaries.period} is not null), '{}')`,
      })
      .from(marketCategories)
      .leftJoin(marketSummaries, eq(marketSummaries.categoryId, marketCategories.id))
      .where(visible ? inArray(marketCategories.id, visible) : undefined)
      .groupBy(marketCategories.id)
      .orderBy(asc(marketCategories.name));
    return { categories: rows };
  });

  /** KPIs del mes, los del mes anterior (para comparar) y cuántas filas tiene cada ranking. */
  app.get("/market/:categoryId/:period", { preHandler: requireAuth }, async (req) => {
    const { categoryId, period } = params.parse(req.params);
    const category = await assertAccess(req, categoryId);
    const { current, previous } = periodDates(period);
    const summaries = await db
      .select()
      .from(marketSummaries)
      .where(and(eq(marketSummaries.categoryId, categoryId), inArray(marketSummaries.period, [current, previous])));
    const summary = summaries.find((s) => s.period === current);
    if (!summary) throw notFound(`Todavía no hay datos de "${category.name}" para ${period}. Probá con otro mes.`, "PERIOD_NOT_FOUND");
    const counts = await db
      .select({ type: marketRankings.type, rows: sql<number>`count(*)::int` })
      .from(marketRankings)
      .where(and(eq(marketRankings.categoryId, categoryId), eq(marketRankings.period, current)))
      .groupBy(marketRankings.type);
    const strip = (s: typeof summary | undefined) =>
      s && { sales: s.sales, units: s.units, listingsWithSales: s.listingsWithSales, avgPrice: s.avgPrice, sellers: s.sellers, updatedAt: s.updatedAt };
    return {
      category,
      period,
      summary: strip(summary),
      previous: strip(summaries.find((s) => s.period === previous)) ?? null,
      rankings: Object.fromEntries(counts.map((c) => [c.type, c.rows])),
    };
  });

  /** Filas de un ranking, ordenadas por puesto. */
  app.get("/market/:categoryId/:period/:type", { preHandler: requireAuth }, async (req) => {
    const { categoryId, period, type } = rankingParams.parse(req.params);
    await assertAccess(req, categoryId);
    const rows = await db
      .select({
        rank: marketRankings.rank,
        rankDelta: marketRankings.rankDelta,
        name: marketRankings.name,
        imageUrl: marketRankings.imageUrl,
        sales: marketRankings.sales,
        salesDelta: marketRankings.salesDelta,
        units: marketRankings.units,
        unitsDelta: marketRankings.unitsDelta,
        salesShare: marketRankings.salesShare,
        unitsShare: marketRankings.unitsShare,
        avgPrice: marketRankings.avgPrice,
        data: marketRankings.data,
      })
      .from(marketRankings)
      .where(and(eq(marketRankings.categoryId, categoryId), eq(marketRankings.period, `${period}-01`), eq(marketRankings.type, type)))
      .orderBy(asc(marketRankings.rank), desc(marketRankings.sales));
    return { type, rows };
  });
}
