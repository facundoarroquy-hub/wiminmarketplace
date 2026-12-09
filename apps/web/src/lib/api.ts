import type { Role } from "@wim/shared";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: options.method ?? (options.body ? "POST" : "GET"),
    credentials: "same-origin",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? "Algo salió mal. Probá de nuevo.");
  return data as T;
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

export type Company = { id: string; name: string; active: boolean; userCount: number; createdAt: string };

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
