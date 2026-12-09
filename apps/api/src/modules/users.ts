import type { FastifyInstance } from "fastify";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { companies, sessions, users } from "../db/schema";
import { audit } from "../lib/audit";
import { badRequest, forbidden, notFound } from "../lib/errors";
import { requireRole } from "../plugins/auth";
import { uuidParam } from "./validation";

const publicUser = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  status: users.status,
  isOwner: users.isOwner,
  companyId: users.companyId,
  companyName: companies.name,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
};

async function loadUser(id: string) {
  const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!user) throw notFound("Ese usuario no existe. Puede que la lista esté desactualizada: recargá la página.", "USER_NOT_FOUND");
  return user;
}

export async function userRoutes(app: FastifyInstance) {
  // Superadmin y asesores ven a todos los usuarios.
  app.get("/users", { preHandler: requireRole("superadmin", "asesor") }, async () => {
    const rows = await db.select(publicUser).from(users).leftJoin(companies, eq(companies.id, users.companyId)).orderBy(asc(users.role), asc(users.email));
    return { users: rows };
  });

  /** Elevar un asesor a superadmin, o quitárselo. Solo superadmin. */
  app.patch("/users/:id/role", { preHandler: requireRole("superadmin") }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const { role } = z.object({ role: z.enum(["superadmin", "asesor"]) }).parse(req.body);
    const target = await loadUser(id);
    if (target.isOwner) throw forbidden("Este usuario es el dueño de la plataforma: su rol de superadmin no se puede quitar.", "OWNER_PROTECTED");
    if (target.id === req.user!.id) throw badRequest("No podés cambiar tu propio rol. Pedíselo a otro superadmin.", "SELF_ROLE_CHANGE");
    if (target.role === "cliente") throw badRequest("Solo los asesores pueden pasar a superadmin. Un cliente no puede tener ese rol.", "CLIENT_CANNOT_BE_ADMIN");
    if (target.role === role) return { ok: true };
    await db.update(users).set({ role, updatedAt: new Date() }).where(eq(users.id, id));
    await audit(req, { action: "user.role_changed", entityType: "user", entityId: id, before: { role: target.role }, after: { role } });
    return { ok: true };
  });

  /** Activar o desactivar. Superadmin a cualquiera (menos al dueño); asesor solo a clientes. */
  app.patch("/users/:id/status", { preHandler: requireRole("superadmin", "asesor") }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const { status } = z.object({ status: z.enum(["active", "disabled"]) }).parse(req.body);
    const target = await loadUser(id);
    if (target.isOwner) throw forbidden("Este usuario es el dueño de la plataforma y no se puede desactivar.", "OWNER_PROTECTED");
    if (target.id === req.user!.id) throw badRequest("No podés desactivar tu propio usuario.", "SELF_DISABLE");
    if (req.user!.role === "asesor" && target.role !== "cliente") throw forbidden("Los asesores solo pueden activar o desactivar clientes.", "ROLE_NOT_ALLOWED");
    if (target.status === status) return { ok: true };
    await db.update(users).set({ status, updatedAt: new Date() }).where(eq(users.id, id));
    if (status === "disabled") {
      await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
    }
    await audit(req, { action: status === "disabled" ? "user.disabled" : "user.enabled", entityType: "user", entityId: id });
    return { ok: true };
  });
}
