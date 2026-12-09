import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, formatDate, roleLabel, type UserRow } from "../lib/api";
import { useMe } from "../lib/auth";
import { Alert, ErrorAlert, Badge, Button, Card, PageTitle } from "../components/ui";

export function UsersPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"todos" | "staff" | "cliente">("todos");
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<{ users: UserRow[] }>("/users").then((r) => r.users) });

  const change = useMutation({
    mutationFn: ({ id, path, body }: { id: string; path: "role" | "status"; body: object }) => api(`/users/${id}/${path}`, { method: "PATCH", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });

  const isSuper = me?.role === "superadmin";
  const rows = (users.data ?? []).filter((u) => filter === "todos" || (filter === "cliente" ? u.role === "cliente" : u.role !== "cliente"));

  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Usuarios" title="Usuarios" subtitle="Todos los usuarios de la plataforma." />
      <div className="flex gap-2">
        {(["todos", "staff", "cliente"] as const).map((f) => (
          <Button key={f} variant={filter === f ? "secondary" : "ghost"} onClick={() => setFilter(f)}>
            {f === "todos" ? "Todos" : f === "staff" ? "Equipo WIM" : "Clientes"}
          </Button>
        ))}
      </div>
      <ErrorAlert error={change.error} />
      <Card>
        {users.isLoading ? (
          <p className="text-text-muted">Cargando…</p>
        ) : users.error ? (
          <ErrorAlert error={users.error} onRetry={() => users.refetch()} />
        ) : rows.length === 0 ? (
          <p className="text-text-muted">No hay usuarios.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-label">
                <tr>
                  <th className="px-4 py-2">Usuario</th>
                  <th className="px-4 py-2">Rol</th>
                  <th className="px-4 py-2">Empresa</th>
                  <th className="px-4 py-2">Último ingreso</th>
                  <th className="px-4 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const self = u.id === me?.id;
                  const canRole = isSuper && !u.isOwner && !self && u.role !== "cliente";
                  const canStatus = !u.isOwner && !self && (isSuper || u.role === "cliente");
                  return (
                    <tr key={u.id} className="border-t border-border-subtle">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-text">{u.name ?? "—"}</div>
                        <div className="text-text-muted">{u.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={u.role === "superadmin" ? "accent" : u.role === "asesor" ? "primary" : "neutral"}>{roleLabel[u.role]}</Badge>
                          {u.isOwner && <Badge>Dueño</Badge>}
                          {u.status === "disabled" && <Badge tone="danger">Desactivado</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-text-muted">{u.companyName ?? "—"}</td>
                      <td className="px-4 py-3 text-text-muted">{formatDate(u.lastLoginAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {canRole && (
                            <Button
                              variant="ghost"
                              disabled={change.isPending}
                              onClick={() => {
                                const role = u.role === "superadmin" ? "asesor" : "superadmin";
                                const msg = role === "superadmin" ? `¿Darle rol superadmin a ${u.email}?` : `¿Quitarle el rol superadmin a ${u.email}?`;
                                if (confirm(msg)) change.mutate({ id: u.id, path: "role", body: { role } });
                              }}
                            >
                              {u.role === "superadmin" ? "Quitar superadmin" : "Hacer superadmin"}
                            </Button>
                          )}
                          {canStatus && (
                            <Button
                              variant={u.status === "active" ? "danger" : "ghost"}
                              disabled={change.isPending}
                              onClick={() => {
                                const status = u.status === "active" ? "disabled" : "active";
                                if (status === "active" || confirm(`¿Desactivar a ${u.email}? Se cierra su sesión y no va a poder entrar.`))
                                  change.mutate({ id: u.id, path: "status", body: { status } });
                              }}
                            >
                              {u.status === "active" ? "Desactivar" : "Activar"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
