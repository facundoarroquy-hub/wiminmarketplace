import type { FastifyRequest } from "fastify";
import { db } from "../db/client";
import { auditLog } from "../db/schema";

type AuditInput = {
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  actorId?: string | null;
};

/** Registra un cambio importante. Nunca hace fallar la request. */
export async function audit(req: FastifyRequest, input: AuditInput) {
  try {
    await db.insert(auditLog).values({
      actorId: input.actorId !== undefined ? input.actorId : (req.user?.id ?? null),
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
      ip: req.ip,
      userAgent: req.headers["user-agent"] ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "audit log failed");
  }
}
