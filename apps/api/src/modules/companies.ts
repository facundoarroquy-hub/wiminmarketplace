import type { FastifyInstance } from "fastify";
import { asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { companies, users } from "../db/schema";
import { audit } from "../lib/audit";
import { requireRole } from "../plugins/auth";

export async function companyRoutes(app: FastifyInstance) {
  const staff = requireRole("superadmin", "asesor");

  app.get("/companies", { preHandler: staff }, async () => {
    const rows = await db
      .select({ id: companies.id, name: companies.name, active: companies.active, createdAt: companies.createdAt, userCount: count(users.id) })
      .from(companies)
      .leftJoin(users, eq(users.companyId, companies.id))
      .groupBy(companies.id)
      .orderBy(asc(companies.name));
    return { companies: rows };
  });

  app.post("/companies", { preHandler: staff }, async (req, reply) => {
    const { name } = z.object({ name: z.string().trim().min(2).max(120) }).parse(req.body);
    const [company] = await db.insert(companies).values({ name, createdBy: req.user!.id }).returning();
    await audit(req, { action: "company.created", entityType: "company", entityId: company!.id, after: { name } });
    reply.code(201);
    return { company };
  });
}
