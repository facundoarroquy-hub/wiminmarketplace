import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url().default("http://localhost:5173"),
  INGEST_API_KEY: z.string().min(24),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default("WIM <no-reply@example.com>"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Mensaje claro en los logs de Render si falta una variable.
  const missing = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  console.error(`Faltan o están mal estas variables de entorno: ${missing}`);
  process.exit(1);
}
export const env = parsed.data;
if (env.NODE_ENV === "production" && /localhost|127\.0\.0\.1/.test(env.APP_URL)) {
  console.error("APP_URL apunta a localhost en producción: los links de los mails no funcionarían. Poné la dirección pública de la web.");
  process.exit(1);
}
export const isProd = env.NODE_ENV === "production";
