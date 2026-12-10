import type { Role } from "@wim/shared";

/**
 * Error que muestra la web. `message` siempre está en español y explica qué pasó.
 * `code` viene de la API (ej. SESSION_EXPIRED) y `requestId` sirve para buscarlo en los logs.
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "UNKNOWN",
    public requestId?: string,
    public field?: string,
    /** Cuerpo completo de la respuesta (ej. la lista de errores de una carga de Excel). */
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const statusMessage = (status: number) => {
  if (status === 502 || status === 503 || status === 504)
    return `El servidor no está respondiendo (error ${status}). Puede estar reiniciándose: probá de nuevo en unos segundos.`;
  if (status === 404) return "No se encontró lo que pediste en el servidor (error 404).";
  if (status >= 500) return `El servidor tuvo un problema (error ${status}). Probá de nuevo en unos minutos.`;
  return `El servidor rechazó el pedido (error ${status}).`;
};

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  const isForm = options.body instanceof FormData;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      credentials: "same-origin",
      headers: options.body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: isForm ? (options.body as FormData) : options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      0,
      navigator.onLine
        ? "No se pudo conectar con el servidor. Puede estar caído o reiniciándose: probá de nuevo en unos segundos."
        : "No tenés conexión a internet. Revisá tu conexión y probá de nuevo.",
      navigator.onLine ? "NETWORK_ERROR" : "OFFLINE",
    );
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // Respuesta que no es JSON: típicamente un proxy o el hosting devolviendo una página de error.
      if (!res.ok) throw new ApiError(res.status, statusMessage(res.status), "BAD_GATEWAY");
      throw new ApiError(res.status, "El servidor respondió algo inesperado. Probá recargar la página.", "INVALID_RESPONSE");
    }
  }

  if (!res.ok) {
    const message = typeof data.error === "string" ? data.error : statusMessage(res.status);
    const err = new ApiError(res.status, message, String(data.code ?? "HTTP_" + res.status), data.requestId as string | undefined, data.field as string | undefined, data);
    onApiError?.(err);
    throw err;
  }
  return data as T;
}

/** Hook global (lo usa main.tsx para manejar sesiones vencidas). */
let onApiError: ((err: ApiError) => void) | null = null;
export const setApiErrorListener = (fn: (err: ApiError) => void) => {
  onApiError = fn;
};

/** Texto para mostrar cualquier error, venga de la API o de un fallo del navegador. */
export function errorText(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return `Ocurrió un error inesperado en la página: ${err.message}`;
  return "Ocurrió un error inesperado. Probá recargar la página.";
}

export type User = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyId: string | null;
  isOwner: boolean;
};

export type UserRow = User & {
  status: "active" | "disabled";
  companyName: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

export type Company = { id: string; name: string; active: boolean; userCount: number; categoryCount: number; createdAt: string };

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  active: boolean;
  companyCount: number;
  createdAt: string;
};

export type CompanyDetail = {
  company: { id: string; name: string; active: boolean; createdAt: string };
  users: { id: string; email: string; name: string | null; status: "active" | "disabled"; lastLoginAt: string | null; createdAt: string }[];
  categories: { id: string; name: string; slug: string; active: boolean; enabledAt: string; enabledByEmail: string | null }[];
  invitations: { id: string; email: string; expiresAt: string; createdAt: string }[];
};

export type Invitation = {
  id: string;
  email: string;
  role: Role;
  companyName: string | null;
  expiresAt: string;
  createdAt: string;
  invitedByEmail: string | null;
};

export const homeFor = (role: Role) => ({ superadmin: "/admin", asesor: "/asesor", cliente: "/cliente" })[role];

export const roleLabel: Record<Role, string> = { superadmin: "Superadmin", asesor: "Asesor", cliente: "Cliente" };

export const formatDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso)) : "—";

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type ImportRow = {
  id: string;
  fileName: string | null;
  source: "make" | "manual";
  status: "processing" | "completed" | "failed";
  period: string | null;
  category: string | null;
  rowsReceived: number;
  rowsInserted: number;
  errors: string[] | null;
  warnings: string[] | null;
  uploadedBy: string | null;
  createdAt: string;
  current: boolean;
};

export type ImportResult = {
  id: string;
  status: "completed" | "failed";
  category: string | null;
  period: string | null;
  rowsInserted: number;
  errors: string[];
  warnings: string[];
};

export type RankingType = "publicaciones" | "catalogo" | "vendedores" | "tiendas" | "marcas" | "modelos";

export type MarketCategory = { id: string; name: string; slug: string; description: string | null; periods: string[] };

export type MarketSummary = { sales: number | null; units: number | null; listingsWithSales: number | null; avgPrice: number | null; sellers: number | null; updatedAt: string };

export type MarketOverview = {
  category: { id: string; name: string };
  period: string;
  summary: MarketSummary;
  previous: MarketSummary | null;
  rankings: Partial<Record<RankingType, number>>;
};

export type RankingRow = {
  rank: number;
  rankDelta: number | null;
  name: string;
  imageUrl: string | null;
  sales: number | null;
  salesDelta: number | null;
  units: number | null;
  unitsDelta: number | null;
  salesShare: number | null;
  unitsShare: number | null;
  avgPrice: number | null;
  data: Record<string, string | number | boolean | null>;
};

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** "2026-12" o "2026-12-01" → "diciembre 2026". */
export const formatPeriod = (p: string | null) => {
  if (!p) return "—";
  const [y, m] = p.split("-");
  return `${MONTHS[Number(m) - 1] ?? m} ${y}`;
};

const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
export const fmt = {
  int: (n: number | null) => (n === null ? "—" : nf.format(n)),
  money: (n: number | null) => (n === null ? "—" : `$ ${nf.format(n)}`),
  /** En millones a partir de 1 M: "$ 64,1 M", "$ 10.251,1 M". */
  moneyShort: (n: number | null) => (n === null ? "—" : Math.abs(n) >= 1e6 ? `$ ${nf1.format(n / 1e6)} M` : `$ ${nf.format(n)}`),
  pct: (n: number | null) => (n === null ? "—" : `${nf2.format(n)} %`),
};

export type TrackedProduct = {
  id: string;
  title: string;
  url: string;
  meliId: string;
  meliIdType: "item" | "user_product" | "catalog_product";
  active: boolean;
  price: number | null;
  currency: string | null;
  priceSource: "test" | "meli" | null;
  status: "pending" | "ok" | "error";
  lastError: string | null;
  checkedAt: string | null;
  createdAt: string;
};

export type ClientProduct = Pick<TrackedProduct, "id" | "title" | "url" | "price" | "currency" | "priceSource" | "checkedAt">;

/** "hace 5 min", "hace 3 h", "hace 2 días". */
export const timeAgo = (iso: string | null) => {
  if (!iso) return "sin consultar todavía";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? "día" : "días"}`;
};

export const formatPrice = (price: number | null, currency: string | null) =>
  price === null ? "—" : `${currency && currency !== "ARS" ? `${currency} ` : "$ "}${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(price)}`;
