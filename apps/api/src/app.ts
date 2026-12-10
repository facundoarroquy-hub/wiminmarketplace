import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { registerErrorHandlers, rateLimitMessage } from "./lib/error-handler";
import { authPlugin } from "./plugins/auth";
import { authRoutes } from "./modules/auth";
import { invitationRoutes } from "./modules/invitations";
import { userRoutes } from "./modules/users";
import { companyRoutes } from "./modules/companies";
import { categoryRoutes } from "./modules/categories";
import { meRoutes } from "./modules/me";
import { importRoutes } from "./modules/imports";
import { marketRoutes } from "./modules/market";
import { productRoutes } from "./modules/products";

z.config(z.locales.es());

/**
 * El front llama a la API por el mismo dominio:
 * - en desarrollo, con el proxy de Vite (/api → :3000)
 * - en producción, con un rewrite de Vercel (/api → Render)
 * Por eso no hace falta CORS y la cookie de sesión es de primera parte.
 */
export function buildApp() {
  // requestId corto: aparece en los errores para poder buscarlo en los logs.
  const app = Fastify({ logger: true, trustProxy: true, genReqId: () => randomUUID().slice(0, 8) });

  registerErrorHandlers(app);
  app.register(cookie);
  app.register(rateLimit, { global: false, errorResponseBuilder: rateLimitMessage });
  app.register(authPlugin);

  app.get("/health", async () => ({ ok: true }));
  app.register(authRoutes);
  app.register(invitationRoutes);
  app.register(userRoutes);
  app.register(companyRoutes);
  app.register(categoryRoutes);
  app.register(meRoutes);
  app.register(importRoutes);
  app.register(marketRoutes);
  app.register(productRoutes);
  return app;
}
