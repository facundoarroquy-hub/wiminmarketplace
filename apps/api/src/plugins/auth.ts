import fp from "fastify-plugin";
import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Role } from "@wim/shared";
import { db } from "../db/client";
import { sessions, users } from "../db/schema";
import { hashToken } from "../lib/tokens";
import { forbidden, unauthorized } from "../lib/errors";
import { isProd } from "../env";

export const SESSION_COOKIE = "wim_session";
export const SESSION_DAYS = 14;

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string | null;
  isOwner: boolean;
  sessionId: string;
};

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

export const cookieOptions = {
  path: "/",
  httpOnly: true,
  sameSite: "lax" as const,
  secure: isProd,
  maxAge: SESSION_DAYS * 24 * 60 * 60,
};

/** Carga request.user desde la cookie de sesión en cada request. */
export const authPlugin = fp(async (app) => {
  app.decorateRequest("user", null);
  app.addHook("onRequest", async (req) => {
    const token = req.cookies[SESSION_COOKIE];
    if (!token) return;
    const [row] = await db
      .select({
        sessionId: sessions.id,
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        companyId: users.companyId,
        isOwner: users.isOwner,
        status: users.status,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
      .limit(1);
    if (row && row.status === "active") {
      const { status: _status, ...user } = row;
      req.user = user;
    }
  });
});

/** preHandler: exige sesión y, opcionalmente, uno de los roles indicados. */
export const requireRole =
  (...roles: Role[]) =>
  async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) throw unauthorized();
    if (roles.length && !roles.includes(req.user.role)) throw forbidden();
  };

export const requireAuth = requireRole();
