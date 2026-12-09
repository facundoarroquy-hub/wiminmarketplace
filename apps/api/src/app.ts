import Fastify from "fastify";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import { z, ZodError } from "zod";

z.config(z.locales.es());
import { HttpError } from "./lib/errors";
import { authPlugin } from "./plugins/auth";
import { authRoutes } from "./modules/auth";
import { invitationRoutes } from "./modules/invitations";
import { userRoutes } from "./modules/users";
import { companyRoutes } from "./modules/companies";

/**
 * El front llama a la API por el mismo dominio:
 * - en desarrollo, con el proxy de Vite (/api → :3000)
 * - en producción, con un rewrite de Vercel (/api → Render)
 * Por eso no hace falta CORS y la cookie de sesión es de primera parte.
 */
export function buildApp() {
  const app = Fastify({ logger: true, trustProxy: true });

  app.register(cookie);
  app.register(rateLimit, { global: false });
  app.register(authPlugin);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: err.issues[0]?.message ?? "Datos inválidos.", issues: err.issues });
    }
    if (err instanceof HttpError) return reply.code(err.statusCode).send({ error: err.message });
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.code(429).send({ error: "Demasiados intentos. Esperá un momento." });
    req.log.error(err);
    return reply.code(500).send({ error: "Error interno." });
  });

  app.get("/health", async () => ({ ok: true }));
  app.register(authRoutes);
  app.register(invitationRoutes);
  app.register(userRoutes);
  app.register(companyRoutes);
  return app;
}
