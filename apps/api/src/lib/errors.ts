/**
 * Errores de la API. Todos responden con el mismo formato:
 *   { error: "mensaje en español para mostrar al usuario", code: "CODIGO", field?: "campo", requestId }
 * El front muestra `error` tal cual, así que tiene que explicar qué pasó y, si se puede, qué hacer.
 */
export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public code: string,
    public field?: string,
    /** Datos extra que van en la respuesta (ej. el link de una invitación cuyo mail falló). */
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, code = "BAD_REQUEST", field?: string) => new HttpError(400, msg, code, field);
export const unauthorized = (msg = "Tenés que iniciar sesión para ver esto.", code = "NOT_AUTHENTICATED") => new HttpError(401, msg, code);
export const forbidden = (msg = "Tu usuario no tiene permiso para hacer esta acción.", code = "FORBIDDEN") => new HttpError(403, msg, code);
export const notFound = (msg = "No encontramos lo que buscás.", code = "NOT_FOUND") => new HttpError(404, msg, code);
export const conflict = (msg: string, code = "CONFLICT", field?: string) => new HttpError(409, msg, code, field);
