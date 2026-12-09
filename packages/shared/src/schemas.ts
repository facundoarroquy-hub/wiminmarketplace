import { z } from "zod";
import { ROLES } from "./roles";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const invitationSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ROLES),
  /** Obligatorio cuando role = "cliente". */
  companyId: z.string().uuid().optional(),
});

/** Evento de actividad que manda el front (visitas a sección, tiempo, acciones). */
export const activityEventSchema = z.object({
  type: z.enum(["page_view", "page_leave", "action"]),
  section: z.string().max(100),
  action: z.string().max(100).optional(),
  durationMs: z.number().int().nonnegative().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type InvitationInput = z.infer<typeof invitationSchema>;
export type ActivityEventInput = z.infer<typeof activityEventSchema>;
