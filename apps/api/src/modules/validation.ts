import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "La contraseña tiene que tener al menos 10 caracteres.")
  .max(200);

export const uuidParam = z.object({ id: z.string().uuid() });
