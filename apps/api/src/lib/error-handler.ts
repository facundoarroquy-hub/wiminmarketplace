import type { FastifyError, FastifyInstance } from "fastify";
import { ZodError, type core } from "zod";
import { HttpError } from "./errors";

/** Nombre legible de cada campo, para armar los mensajes de validación. */
const FIELD_LABELS: Record<string, string> = {
  email: "El email",
  password: "La contraseña",
  name: "El nombre",
  role: "El rol",
  companyId: "La empresa",
  status: "El estado",
  token: "El link",
  id: "El identificador",
  categoryId: "La categoría",
  period: "El mes",
  type: "El tipo de ranking",
};

function issueMessage(issue: core.$ZodIssue): string {
  const key = String(issue.path[issue.path.length - 1] ?? "");
  const label = FIELD_LABELS[key] ?? (key ? `El campo "${key}"` : "Los datos enviados");
  switch (issue.code) {
    case "invalid_type":
      return /undefined|indefinido|nulo|null/i.test(issue.message)
        ? key ? `Falta completar: ${label.replace(/^(El|La|Los) /, "").toLowerCase()}.` : "No llegaron los datos del formulario."
        : `${label} tiene un formato incorrecto.`;
    case "too_small":
      if (issue.origin === "string" && issue.minimum === 1) return `Falta completar: ${label.replace(/^(El|La|Los) /, "").toLowerCase()}.`;
      return issue.origin === "string" ? `${label} tiene que tener al menos ${issue.minimum} caracteres.` : `${label} es demasiado chico.`;
    case "too_big":
      return issue.origin === "string" ? `${label} puede tener como máximo ${issue.maximum} caracteres.` : `${label} es demasiado grande.`;
    case "invalid_format":
      if (issue.format === "email") return "El email no es válido. Revisá que esté bien escrito (ej: nombre@empresa.com).";
      if (issue.format === "uuid") return `${label} no es válido.`;
      if (issue.format === "regex" && key === "period") return "El mes tiene que tener formato AAAA-MM (ej: 2026-12).";
      return `${label} tiene un formato incorrecto.`;
    case "invalid_value":
      return `${label} no es una opción válida.`;
    default:
      // Mensajes propios definidos en los schemas (ej. passwordSchema) ya vienen en español.
      return issue.message;
  }
}

/** Drizzle envuelve el error real en `cause` (y un fallo de conexión puede ser un AggregateError). */
function errorCodes(err: unknown, depth = 0): string[] {
  if (!err || typeof err !== "object" || depth > 4) return [];
  const e = err as { code?: unknown; cause?: unknown; errors?: unknown[] };
  return [
    ...(typeof e.code === "string" ? [e.code] : []),
    ...errorCodes(e.cause, depth + 1),
    ...(Array.isArray(e.errors) ? e.errors.flatMap((x) => errorCodes(x, depth + 1)) : []),
  ];
}

/** Errores de Postgres más comunes, traducidos. */
function databaseError(err: unknown): { status: number; message: string; code: string } | null {
  for (const code of errorCodes(err)) {
    const mapped = mapDbCode(code);
    if (mapped) return mapped;
  }
  return null;
}

function mapDbCode(code: string): { status: number; message: string; code: string } | null {
  switch (code) {
    case "23505":
      return { status: 409, code: "DUPLICATE", message: "Ya existe un registro con esos datos. Revisá que no esté repetido." };
    case "23503":
      return { status: 409, code: "IN_USE_OR_MISSING", message: "La operación hace referencia a un dato que no existe o que está en uso por otro registro." };
    case "ECONNREFUSED":
    case "ENOTFOUND":
    case "ETIMEDOUT":
    case "CONNECT_TIMEOUT":
    case "ECONNRESET":
    case "EHOSTUNREACH":
    case "57P01":
    case "53300":
    case "28P01":
      return { status: 503, code: "DATABASE_UNAVAILABLE", message: "No se pudo conectar con la base de datos. Probá de nuevo en unos minutos." };
    default:
      return null;
  }
}

export function registerErrorHandlers(app: FastifyInstance) {
  app.setErrorHandler((err: FastifyError | Error, req, reply) => {
    const requestId = req.id;

    if (err instanceof ZodError) {
      const messages = [...new Set(err.issues.map(issueMessage))];
      const field = err.issues[0]?.path.map(String).join(".") || undefined;
      return reply.code(400).send({ error: messages.join(" "), code: "VALIDATION", field, requestId });
    }

    if (err instanceof HttpError) {
      return reply.code(err.statusCode).send({ ...err.extra, error: err.message, code: err.code, field: err.field, requestId });
    }

    const fe = err as FastifyError & { detail?: string };

    // Errores propios de Fastify (body mal formado, demasiado grande, etc.)
    if (fe.code === "FST_ERR_CTP_INVALID_JSON_BODY" || fe.code === "FST_ERR_CTP_EMPTY_JSON_BODY" || (fe.statusCode === 400 && fe.code?.startsWith("FST_"))) {
      return reply.code(400).send({ error: "Los datos enviados no tienen un formato válido.", code: "INVALID_BODY", requestId });
    }
    if (fe.code === "FST_REQ_FILE_TOO_LARGE" || fe.code === "FST_ERR_CTP_BODY_TOO_LARGE" && req.url.includes("import")) {
      return reply.code(413).send({ error: "El archivo pesa más de 20 MB. Revisá que sea el Excel correcto.", code: "FILE_TOO_LARGE", requestId });
    }
    if (fe.code === "FST_INVALID_MULTIPART_CONTENT_TYPE") {
      return reply.code(400).send({ error: "No llegó ningún archivo. Mandá el Excel como multipart/form-data en el campo \"file\".", code: "FILE_MISSING", requestId });
    }
    if (fe.code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      return reply.code(413).send({ error: "Lo que enviaste es demasiado grande.", code: "BODY_TOO_LARGE", requestId });
    }
    if (fe.statusCode === 429) {
      return reply.code(429).send({ error: fe.message, code: "RATE_LIMITED", requestId });
    }

    const db = databaseError(fe);
    if (db) {
      req.log.error({ err }, "database error");
      return reply.code(db.status).send({ error: db.message, code: db.code, requestId });
    }

    // Error inesperado: se registra completo y al usuario se le da el código para rastrearlo.
    req.log.error({ err }, "unexpected error");
    return reply.code(500).send({
      error: `Ocurrió un error inesperado en el servidor. Ya quedó registrado. Si se repite, pasale este código a soporte: ${requestId}.`,
      code: "INTERNAL",
      requestId,
    });
  });

  app.setNotFoundHandler((req, reply) => {
    reply.code(404).send({ error: `La dirección ${req.method} ${req.url} no existe en la API.`, code: "ROUTE_NOT_FOUND", requestId: req.id });
  });
}

/** Mensaje del límite de intentos, con el tiempo que falta. */
export const rateLimitMessage = (_req: unknown, context: { ttl: number }) => {
  const seconds = Math.max(1, Math.ceil(context.ttl / 1000));
  const wait = seconds >= 60 ? `${Math.ceil(seconds / 60)} minuto${seconds >= 120 ? "s" : ""}` : `${seconds} segundos`;
  return { statusCode: 429, message: `Hiciste demasiados intentos seguidos. Por seguridad, esperá ${wait} y probá de nuevo.` };
};
