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

/** Producto que el asesor carga para un cliente (monitor de precios). */
export const trackedProductSchema = z.object({
  title: z.string().trim().min(2, "El título tiene que tener al menos 2 caracteres.").max(200),
  url: z.string().trim().min(1, "Pegá el link de la publicación.").max(2000),
});
export type TrackedProductInput = z.infer<typeof trackedProductSchema>;
