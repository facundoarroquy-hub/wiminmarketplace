import Fastify from "fastify";
import cors from "@fastify/cors";
import { env } from "./env";

export function buildApp() {
  const app = Fastify({ logger: true, trustProxy: true });

  // En producción el front llama a la API por el mismo dominio (rewrite /api de Vercel),
  // así que CORS solo hace falta en desarrollo.
  if (env.NODE_ENV !== "production") {
    app.register(cors, { origin: env.WEB_ORIGIN, credentials: true });
  }

  app.get("/health", async () => ({ ok: true }));

  // Módulos a implementar (ver docs/PLAN.md):
  // auth, invitations, users, companies, categories, metrics, ingest, activity, audit
  return app;
}
