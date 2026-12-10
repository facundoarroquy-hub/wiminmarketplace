import { timingSafeEqual, createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { env } from "../env";
import { unauthorized } from "./errors";

/** Compara la clave de Make (header x-api-key) con INGEST_API_KEY sin filtrar tiempos. */
export function apiKeyOk(given: unknown) {
  if (typeof given !== "string" || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(env.INGEST_API_KEY).digest();
  return timingSafeEqual(a, b);
}

/** preHandler para las rutas que llama Make. */
export async function requireIngestKey(req: FastifyRequest) {
  if (!apiKeyOk(req.headers["x-api-key"]))
    throw unauthorized("Falta la clave de carga o es incorrecta. Revisá el header x-api-key en el escenario de Make.", "INGEST_KEY_INVALID");
}
