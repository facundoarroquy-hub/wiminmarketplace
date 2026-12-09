import { createHash, randomBytes } from "node:crypto";

/** Token aleatorio para links y sesiones. En la base solo se guarda su hash. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const DAY = 24 * 60 * 60 * 1000;
export const fromNow = (ms: number) => new Date(Date.now() + ms);
