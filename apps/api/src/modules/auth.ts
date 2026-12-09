import type { FastifyInstance } from "fastify";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { loginSchema } from "@wim/shared";
import { db } from "../db/client";
import { companies, passwordResets, sessions, users } from "../db/schema";
import { DAY, fromNow, hashToken, newToken } from "../lib/tokens";
import { hashPassword, verifyPassword } from "../lib/password";
import { audit } from "../lib/audit";
import { HttpError, badRequest, forbidden, unauthorized } from "../lib/errors";
import { passwordResetMail, sendMail } from "../lib/mail";
import { env } from "../env";
import { COMPANY_INACTIVE_MESSAGE, SESSION_COOKIE, SESSION_DAYS, cookieOptions, requireAuth } from "../plugins/auth";
import { passwordSchema } from "./validation";

export async function createSession(userId: string, ip: string, userAgent: string | undefined) {
  const token = newToken();
  await db.insert(sessions).values({
    userId,
    tokenHash: hashToken(token),
    ip,
    userAgent: userAgent ?? null,
    expiresAt: fromNow(SESSION_DAYS * DAY),
  });
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, userId));
  return token;
}

/** Crea un link de un solo uso para definir contraseña y lo manda por mail. */
export async function issuePasswordReset(userId: string, email: string, log: FastifyInstance["log"]) {
  const token = newToken();
  await db.insert(passwordResets).values({ userId, tokenHash: hashToken(token), expiresAt: fromNow(DAY / 24) });
  const url = `${env.APP_URL}/restablecer/${token}`;
  try {
    await sendMail(passwordResetMail(email, url), log);
  } catch (err) {
    log.error({ err }, "password reset mail failed");
    throw new HttpError(502, `No pudimos enviar el mail a ${email} (${(err as Error).message}). Probá de nuevo en unos minutos.`, "MAIL_FAILED");
  }
  return url;
}

export async function authRoutes(app: FastifyInstance) {
  app.post(
    "/auth/login",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const { email, password } = loginSchema.parse(req.body);
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      const ok = user?.passwordHash ? await verifyPassword(user.passwordHash, password) : false;
      if (!user || !ok) {
        await audit(req, { action: "auth.login_failed", entityType: "user", entityId: user?.id, after: { email }, actorId: null });
        // Por seguridad no se dice cuál de los dos está mal (así no se puede averiguar qué emails tienen cuenta).
        throw unauthorized("El email o la contraseña no son correctos. Si no tenés contraseña o no te la acordás, usá “¿Olvidaste tu contraseña?”.", "INVALID_CREDENTIALS");
      }
      if (user.status !== "active") {
        await audit(req, { action: "auth.login_blocked_disabled", entityType: "user", entityId: user.id, actorId: null });
        throw forbidden("Tu usuario está desactivado. Si creés que es un error, contactá a tu asesor o al administrador.", "USER_DISABLED");
      }
      if (user.role === "cliente" && user.companyId) {
        const [company] = await db.select({ active: companies.active }).from(companies).where(eq(companies.id, user.companyId)).limit(1);
        if (company && !company.active) {
          await audit(req, { action: "auth.login_blocked_company_inactive", entityType: "user", entityId: user.id, actorId: null });
          throw forbidden(COMPANY_INACTIVE_MESSAGE, "COMPANY_INACTIVE");
        }
      }
      const token = await createSession(user.id, req.ip, req.headers["user-agent"]);
      reply.setCookie(SESSION_COOKIE, token, cookieOptions);
      await audit(req, { action: "auth.login", entityType: "user", entityId: user.id, actorId: user.id });
      return { user: { id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId, isOwner: user.isOwner } };
    },
  );

  app.post("/auth/logout", async (req, reply) => {
    if (req.user) {
      await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, req.user.sessionId));
      await audit(req, { action: "auth.logout", entityType: "user", entityId: req.user.id });
    }
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/auth/me", { preHandler: requireAuth }, async (req) => {
    const { sessionId: _s, ...user } = req.user!;
    return { user };
  });

  /** Siempre responde ok, exista o no el mail, para no revelar quién tiene cuenta. */
  app.post(
    "/auth/forgot-password",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (req) => {
      const { email } = z.object({ email: z.string().trim().toLowerCase().email() }).parse(req.body);
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (user && user.status === "active") {
        await issuePasswordReset(user.id, user.email, req.log);
        await audit(req, { action: "auth.password_reset_requested", entityType: "user", entityId: user.id, actorId: null });
      }
      return { ok: true };
    },
  );

  app.post("/auth/reset-password", async (req, reply) => {
    const { token, password } = z.object({ token: z.string().min(10), password: passwordSchema }).parse(req.body);
    const [reset] = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.tokenHash, hashToken(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
      .limit(1);
    if (!reset) {
      const [any] = await db.select().from(passwordResets).where(eq(passwordResets.tokenHash, hashToken(token))).limit(1);
      if (!any) throw badRequest("El link no es válido. Revisá que lo hayas copiado completo o pedí uno nuevo desde “¿Olvidaste tu contraseña?”.", "RESET_INVALID");
      if (any.usedAt) throw badRequest("Este link ya se usó. Si necesitás cambiar la contraseña otra vez, pedí uno nuevo.", "RESET_USED");
      throw badRequest("El link venció (dura 1 hora). Pedí uno nuevo desde “¿Olvidaste tu contraseña?”.", "RESET_EXPIRED");
    }
    const [user] = await db.select().from(users).where(eq(users.id, reset.userId)).limit(1);
    if (!user || user.status !== "active") throw forbidden("Tu usuario está desactivado, así que no podés cambiar la contraseña. Contactá a tu asesor o al administrador.", "USER_DISABLED");

    await db.transaction(async (tx) => {
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, reset.id));
      await tx.update(users).set({ passwordHash: await hashPassword(password), updatedAt: new Date() }).where(eq(users.id, user.id));
      // Cierra las otras sesiones abiertas.
      await tx.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
    });
    await audit(req, { action: "auth.password_changed", entityType: "user", entityId: user.id, actorId: user.id });

    const sessionToken = await createSession(user.id, req.ip, req.headers["user-agent"]);
    reply.setCookie(SESSION_COOKIE, sessionToken, cookieOptions);
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId, isOwner: user.isOwner } };
  });
}
