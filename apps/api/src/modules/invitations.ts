import type { FastifyInstance } from "fastify";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { canInvite, invitationSchema, type Role } from "@wim/shared";
import { db } from "../db/client";
import { companies, invitations, users } from "../db/schema";
import { DAY, fromNow, hashToken, newToken } from "../lib/tokens";
import { hashPassword } from "../lib/password";
import { audit } from "../lib/audit";
import { HttpError, badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { invitationMail, sendMail } from "../lib/mail";
import { env } from "../env";
import { SESSION_COOKIE, cookieOptions, requireRole } from "../plugins/auth";
import { createSession } from "./auth";
import { passwordSchema, uuidParam } from "./validation";

const INVITATION_DAYS = 7;

const pendingWhere = () => and(isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date()));

async function findValidByToken(token: string) {
  const [row] = await db
    .select({ invitation: invitations, companyName: companies.name })
    .from(invitations)
    .leftJoin(companies, eq(companies.id, invitations.companyId))
    .where(and(eq(invitations.tokenHash, hashToken(token)), isNull(invitations.acceptedAt), isNull(invitations.revokedAt), gt(invitations.expiresAt, new Date())))
    .limit(1);
  return row;
}

async function send(app: FastifyInstance, email: string, token: string, inviterName: string) {
  const inviteUrl = `${env.APP_URL}/invitacion/${token}`;
  try {
    await sendMail(invitationMail(email, inviteUrl, inviterName), app.log);
  } catch (err) {
    app.log.error({ err }, "invitation mail failed");
    // Solo lo ve quien invita (superadmin o asesor): así puede mandarle el link por otro medio.
    throw new HttpError(
      502,
      `La invitación quedó creada, pero no se pudo enviar el mail a ${email}: ${(err as Error).message}. Copiá el link de abajo y mandáselo por otro medio (WhatsApp, tu mail), o probá con “Reenviar” más tarde.`,
      "MAIL_FAILED",
      undefined,
      { inviteUrl },
    );
  }
}

/** Explica por qué un link de invitación no sirve. */
async function invalidTokenError(token: string) {
  const [inv] = await db.select().from(invitations).where(eq(invitations.tokenHash, hashToken(token))).limit(1);
  if (!inv) return badRequest("El link de invitación no es válido. Revisá que lo hayas copiado completo o pedí que te inviten de nuevo.", "INVITATION_INVALID");
  if (inv.acceptedAt) return badRequest("Esta invitación ya se usó para crear la cuenta. Ingresá con tu email y contraseña.", "INVITATION_USED");
  if (inv.revokedAt) return badRequest("Esta invitación fue cancelada o reemplazada por una más nueva. Buscá el último mail o pedí que te inviten de nuevo.", "INVITATION_REVOKED");
  return badRequest("La invitación venció (dura 7 días). Pedí a quien te invitó que te la reenvíe.", "INVITATION_EXPIRED");
}

export async function invitationRoutes(app: FastifyInstance) {
  const staff = requireRole("superadmin", "asesor");

  app.get("/invitations", { preHandler: staff }, async (req) => {
    const rows = await db
      .select({
        id: invitations.id,
        email: invitations.email,
        role: invitations.role,
        companyId: invitations.companyId,
        companyName: companies.name,
        expiresAt: invitations.expiresAt,
        createdAt: invitations.createdAt,
        invitedByEmail: users.email,
      })
      .from(invitations)
      .leftJoin(companies, eq(companies.id, invitations.companyId))
      .leftJoin(users, eq(users.id, invitations.invitedBy))
      .where(pendingWhere())
      .orderBy(desc(invitations.createdAt));
    // El asesor solo gestiona invitaciones de clientes.
    return { invitations: req.user!.role === "superadmin" ? rows : rows.filter((r) => r.role === "cliente") };
  });

  app.post("/invitations", { preHandler: staff }, async (req, reply) => {
    const input = invitationSchema.parse(req.body);
    const me = req.user!;
    if (!canInvite(me.role, input.role))
      throw forbidden(me.role === "asesor" ? "Los asesores solo pueden invitar clientes." : `No podés invitar usuarios con rol ${input.role}.`, "ROLE_NOT_ALLOWED");

    let companyId: string | null = null;
    if (input.role === "cliente") {
      if (!input.companyId) throw badRequest("Para invitar a un cliente tenés que elegir su empresa.", "COMPANY_REQUIRED", "companyId");
      const [company] = await db.select().from(companies).where(eq(companies.id, input.companyId)).limit(1);
      if (!company) throw badRequest("La empresa elegida ya no existe. Recargá la página y elegí otra.", "COMPANY_NOT_FOUND", "companyId");
      if (!company.active) throw badRequest(`La empresa ${company.name} está desactivada. Activala antes de invitar usuarios.`, "COMPANY_INACTIVE", "companyId");
      companyId = company.id;
    }

    const [existing] = await db.select({ id: users.id, status: users.status }).from(users).where(eq(users.email, input.email)).limit(1);
    if (existing)
      throw conflict(
        existing.status === "disabled"
          ? `${input.email} ya tiene una cuenta, pero está desactivada. Podés reactivarla desde Usuarios.`
          : `${input.email} ya tiene una cuenta activa. No hace falta invitarlo.`,
        "USER_EXISTS",
        "email",
      );

    const token = newToken();
    const invitation = await db.transaction(async (tx) => {
      // Una sola invitación pendiente por email: se revocan las anteriores.
      await tx.update(invitations).set({ revokedAt: new Date() }).where(and(eq(invitations.email, input.email), isNull(invitations.acceptedAt), isNull(invitations.revokedAt)));
      const [created] = await tx
        .insert(invitations)
        .values({ email: input.email, role: input.role, companyId, tokenHash: hashToken(token), invitedBy: me.id, expiresAt: fromNow(INVITATION_DAYS * DAY) })
        .returning();
      return created!;
    });

    await send(app, input.email, token, me.name ?? me.email);
    await audit(req, { action: "invitation.sent", entityType: "invitation", entityId: invitation.id, after: { email: input.email, role: input.role, companyId } });
    reply.code(201);
    return { invitation: { id: invitation.id, email: invitation.email, role: invitation.role, companyId, expiresAt: invitation.expiresAt } };
  });

  async function loadManageable(id: string, role: Role) {
    const [inv] = await db.select().from(invitations).where(and(eq(invitations.id, id), pendingWhere())).limit(1);
    if (!inv) throw notFound("Esta invitación ya no está pendiente: puede que la hayan aceptado, cancelado o que haya vencido. Recargá la lista.", "INVITATION_NOT_PENDING");
    if (!canInvite(role, inv.role)) throw forbidden("Los asesores solo pueden gestionar invitaciones de clientes.", "ROLE_NOT_ALLOWED");
    return inv;
  }

  app.post("/invitations/:id/revoke", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const inv = await loadManageable(id, req.user!.role);
    await db.update(invitations).set({ revokedAt: new Date() }).where(eq(invitations.id, inv.id));
    await audit(req, { action: "invitation.revoked", entityType: "invitation", entityId: inv.id, before: { email: inv.email, role: inv.role } });
    return { ok: true };
  });

  app.post("/invitations/:id/resend", { preHandler: staff }, async (req) => {
    const { id } = uuidParam.parse(req.params);
    const inv = await loadManageable(id, req.user!.role);
    const token = newToken();
    await db.update(invitations).set({ tokenHash: hashToken(token), expiresAt: fromNow(INVITATION_DAYS * DAY) }).where(eq(invitations.id, inv.id));
    await send(app, inv.email, token, req.user!.name ?? req.user!.email);
    await audit(req, { action: "invitation.resent", entityType: "invitation", entityId: inv.id });
    return { ok: true };
  });

  /** Público: datos para mostrar en la pantalla de "crear cuenta". */
  app.get("/invitations/token/:token", async (req) => {
    const { token } = z.object({ token: z.string().min(10) }).parse(req.params);
    const row = await findValidByToken(token);
    if (!row) throw await invalidTokenError(token);
    return { email: row.invitation.email, role: row.invitation.role, companyName: row.companyName };
  });

  app.post("/invitations/accept", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { token, name, password } = z
      .object({ token: z.string().min(10), name: z.string().trim().min(2).max(120), password: passwordSchema })
      .parse(req.body);
    const row = await findValidByToken(token);
    if (!row) throw await invalidTokenError(token);
    const inv = row.invitation;
    if (inv.companyId) {
      const [company] = await db.select({ active: companies.active, name: companies.name }).from(companies).where(eq(companies.id, inv.companyId)).limit(1);
      if (company && !company.active)
        throw badRequest(`La empresa ${company.name} está desactivada, así que por ahora no se pueden crear cuentas nuevas. Contactá a quien te invitó.`, "COMPANY_INACTIVE");
    }

    const user = await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.email, inv.email)).limit(1);
      if (existing) throw conflict("Ya existe una cuenta con este email. Ingresá con tu email y contraseña.", "USER_EXISTS");
      const [created] = await tx
        .insert(users)
        .values({ email: inv.email, name, passwordHash: await hashPassword(password), role: inv.role, companyId: inv.companyId })
        .returning();
      await tx.update(invitations).set({ acceptedAt: new Date() }).where(eq(invitations.id, inv.id));
      return created!;
    });

    await audit(req, { action: "invitation.accepted", entityType: "user", entityId: user.id, actorId: user.id, after: { email: user.email, role: user.role, companyId: user.companyId } });
    const sessionToken = await createSession(user.id, req.ip, req.headers["user-agent"]);
    reply.setCookie(SESSION_COOKIE, sessionToken, cookieOptions);
    return { user: { id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId, isOwner: user.isOwner } };
  });
}
