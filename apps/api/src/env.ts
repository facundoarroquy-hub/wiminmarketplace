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

export const env = envSchema.parse(process.env);
export const isProd = env.NODE_ENV === "production";
