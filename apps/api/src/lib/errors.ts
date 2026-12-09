export class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}
export const badRequest = (msg: string) => new HttpError(400, msg);
export const unauthorized = (msg = "Tenés que iniciar sesión.") => new HttpError(401, msg);
export const forbidden = (msg = "No tenés permiso para hacer esto.") => new HttpError(403, msg);
export const notFound = (msg = "No encontrado.") => new HttpError(404, msg);
export const conflict = (msg: string) => new HttpError(409, msg);
