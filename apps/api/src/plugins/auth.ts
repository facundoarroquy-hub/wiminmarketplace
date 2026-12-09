import fp from "fastify-plugin";
import type { FastifyReply, FastifyRequest } from "fastify";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Role } from "@wim/shared";
import { db } from "../db/client";
import { companies, sessions, users } from "../db/schema";
import { hashToken } from "../lib/tokens";
import { forbidden, unauthorized } from "../lib/errors";
import { isProd } from "../env";

export const SESSION_COOKIE = "wim_session";
export const COMPANY_INACTIVE_MESSAGE =
  "La empresa a la que pertenece tu usuario está desactivada, así que por ahora no podés entrar. Contactá a tu asesor.";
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
    /** Había cookie de sesión pero ya no es válida (venció, se cerró o el usuario fue desactivado). */
    sessionProblem: "expired" | "disabled" | "company_inactive" | null;
  }
}

const ROLE_LABEL: Record<Role, string> = { superadmin: "superadmin", asesor: "asesores", cliente: "clientes" };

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
  app.decorateRequest("sessionProblem", null);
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
        companyActive: companies.active,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .leftJoin(companies, eq(companies.id, users.companyId))
      .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
      .limit(1);
    if (!row) {
      req.sessionProblem = "expired";
    } else if (row.status !== "active") {
      req.sessionProblem = "disabled";
    } else if (row.role === "cliente" && row.companyActive === false) {
      req.sessionProblem = "company_inactive";
    } else {
      const { status: _status, companyActive: _companyActive, ...user } = row;
      req.user = user;
    }
  });
});

/** preHandler: exige sesión y, opcionalmente, uno de los roles indicados. */
export const requireRole =
  (...roles: Role[]) =>
  async (req: FastifyRequest, _reply: FastifyReply) => {
    if (!req.user) {
      if (req.sessionProblem === "disabled")
        throw unauthorized("Tu usuario está desactivado. Si creés que es un error, contactá a tu asesor o al administrador.", "USER_DISABLED");
      if (req.sessionProblem === "company_inactive") throw unauthorized(COMPANY_INACTIVE_MESSAGE, "COMPANY_INACTIVE");
      if (req.sessionProblem === "expired")
        throw unauthorized("Tu sesión venció o se cerró (por ejemplo, si cambiaste la contraseña). Volvé a ingresar.", "SESSION_EXPIRED");
      throw unauthorized();
    }
    if (roles.length && !roles.includes(req.user.role))
      throw forbidden(`Esta acción es solo para ${roles.map((r) => ROLE_LABEL[r]).join(" y ")}. Tu usuario es ${req.user.role}.`, "ROLE_NOT_ALLOWED");
  };

export const requireAuth = requireRole();
