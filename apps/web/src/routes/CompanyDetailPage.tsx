import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, formatDate, type Category, type CompanyDetail } from "../lib/api";
import { Alert, Badge, Button, Card, ErrorAlert, Field, PageTitle } from "../components/ui";
import { ProductsCard } from "../components/ProductsCard";

export function CompanyDetailPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["company", id], queryFn: () => api<CompanyDetail>(`/companies/${id}`) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["company", id] });
    qc.invalidateQueries({ queryKey: ["companies"] });
  };

  if (detail.isLoading) return <p className="text-text-muted">Cargando…</p>;
  if (detail.error || !detail.data)
    return (
      <div className="flex flex-col gap-4">
        <Link to=".." relative="path" className="text-sm text-label hover:underline">← Empresas</Link>
        <ErrorAlert error={detail.error} onRetry={() => detail.refetch()} />
      </div>
    );

  const { company, users, categories, invitations } = detail.data;
  return (
    <div className="flex flex-col gap-6">
      <Link to=".." relative="path" className="text-sm text-label hover:underline">← Empresas</Link>
      <CompanyHeader company={company} onChange={refresh} />
      {!company.active && (
        <Alert kind="info">Esta empresa está desactivada: sus usuarios no pueden entrar y no se pueden invitar nuevos.</Alert>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <CategoriesCard companyId={company.id} enabled={categories} onChange={refresh} />
        <div className="flex flex-col gap-6">
          <UsersCard users={users} onChange={refresh} />
          <InviteCard companyId={company.id} active={company.active} invitations={invitations} onChange={refresh} />
        </div>
      </div>
      <ProductsCard companyId={company.id} />
    </div>
  );
}

function CompanyHeader({ company, onChange }: { company: CompanyDetail["company"]; onChange: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(company.name);
  const update = useMutation({
    mutationFn: (body: object) => api(`/companies/${company.id}`, { method: "PATCH", body }),
    onSuccess: () => {
      setEditing(false);
      onChange();
    },
  });

  if (editing)
    return (
      <form
        className="flex flex-col gap-3 sm:max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ name });
        }}
      >
        <Field label="Nombre de la empresa" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
        <ErrorAlert error={update.error} />
        <div className="flex gap-2">
          <Button type="submit" disabled={update.isPending}>Guardar</Button>
          <Button type="button" variant="ghost" onClick={() => { setEditing(false); setName(company.name); update.reset(); }}>Cancelar</Button>
        </div>
      </form>
    );

  return (
    <div className="flex flex-col gap-3">
      <PageTitle
        crumb="Empresas"
        title={company.name}
        subtitle={`Creada el ${formatDate(company.createdAt)}`}
        actions={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setEditing(true)}>Cambiar nombre</Button>
            <Button
              variant={company.active ? "danger" : "secondary"}
              disabled={update.isPending}
              onClick={() => {
                if (!company.active || confirm(`¿Desactivar ${company.name}? Sus usuarios se desconectan y no van a poder entrar hasta que la actives de nuevo.`))
                  update.mutate({ active: !company.active });
              }}
            >
              {company.active ? "Desactivar empresa" : "Activar empresa"}
            </Button>
          </div>
        }
      />
      {!editing && <ErrorAlert error={update.error} />}
    </div>
  );
}

function CategoriesCard({ companyId, enabled, onChange }: { companyId: string; enabled: CompanyDetail["categories"]; onChange: () => void }) {
  const all = useQuery({ queryKey: ["categories"], queryFn: () => api<{ categories: Category[] }>("/categories").then((r) => r.categories) });
  const enabledIds = useMemo(() => enabled.map((c) => c.id).sort().join(","), [enabled]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(enabled.map((c) => c.id)));
  useEffect(() => setSelected(new Set(enabledIds ? enabledIds.split(",") : [])), [enabledIds]);

  const save = useMutation({
    mutationFn: () => api<{ added: number; removed: number }>(`/companies/${companyId}/categories`, { method: "PUT", body: { categoryIds: [...selected] } }),
    onSuccess: () => {
      onChange();
      all.refetch();
    },
  });

  const dirty = [...selected].sort().join(",") !== enabledIds;
  // Se muestran las activas y las inactivas que la empresa todavía tiene habilitadas.
  const options = (all.data ?? []).filter((c) => c.active || selected.has(c.id) || enabled.some((e) => e.id === c.id));
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Card label="Panel del cliente" title="Categorías habilitadas">
      <p className="text-sm text-text-muted">Los usuarios de esta empresa solo ven las métricas de las categorías marcadas.</p>
      <div className="mt-4">
        {all.isLoading ? (
          <p className="text-text-muted">Cargando…</p>
        ) : all.error ? (
          <ErrorAlert error={all.error} onRetry={() => all.refetch()} />
        ) : !options.length ? (
          <Alert kind="info">
            Todavía no hay categorías creadas. <Link to="../../categorias" relative="path" className="underline">Crealas en Categorías</Link>.
          </Alert>
        ) : (
          <ul className="flex flex-col gap-1">
            {options.map((c) => (
              <li key={c.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-2">
                  <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                  <span className="flex-1">{c.name}</span>
                  {!c.active && <Badge tone="danger">Inactiva</Badge>}
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-3">
        <ErrorAlert error={save.error} />
        {save.isSuccess && !dirty && <Alert kind="success">Cambios guardados.</Alert>}
        <div className="flex gap-2">
          <Button disabled={!dirty || save.isPending} onClick={() => save.mutate()}>Guardar categorías</Button>
          {dirty && <Button variant="ghost" onClick={() => setSelected(new Set(enabledIds ? enabledIds.split(",") : []))}>Descartar</Button>}
        </div>
      </div>
    </Card>
  );
}

function UsersCard({ users, onChange }: { users: CompanyDetail["users"]; onChange: () => void }) {
  const change = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api(`/users/${id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: onChange,
  });
  return (
    <Card label="Usuarios" title={`${users.length} ${users.length === 1 ? "usuario" : "usuarios"}`}>
      <ErrorAlert error={change.error} />
      {!users.length ? (
        <p className="text-text-muted">Todavía nadie aceptó una invitación de esta empresa.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border-subtle">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-semibold">
                  {u.name ?? u.email}
                  {u.status === "disabled" && <Badge tone="danger">Desactivado</Badge>}
                </div>
                <div className="text-xs text-text-muted">{u.email} · último ingreso {formatDate(u.lastLoginAt)}</div>
              </div>
              <Button
                variant={u.status === "active" ? "danger" : "ghost"}
                disabled={change.isPending}
                onClick={() => {
                  const status = u.status === "active" ? "disabled" : "active";
                  if (status === "active" || confirm(`¿Desactivar a ${u.email}?`)) change.mutate({ id: u.id, status });
                }}
              >
                {u.status === "active" ? "Desactivar" : "Activar"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function InviteCard({ companyId, active, invitations, onChange }: { companyId: string; active: boolean; invitations: CompanyDetail["invitations"]; onChange: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const invite = useMutation({
    mutationFn: () => api("/invitations", { body: { email, role: "cliente", companyId } }),
    onSuccess: () => {
      setEmail("");
      onChange();
      qc.invalidateQueries({ queryKey: ["invitations"] });
    },
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "revoke" | "resend" }) => api(`/invitations/${id}/${action}`, { body: {} }),
    onSuccess: onChange,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate();
  };

  return (
    <Card label="Invitaciones" title="Sumar usuarios">
      {active ? (
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submit}>
          <div className="flex-1">
            <Field label="Email del nuevo usuario" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" disabled={invite.isPending}>Invitar</Button>
        </form>
      ) : (
        <p className="text-sm text-text-muted">Activá la empresa para poder invitar usuarios.</p>
      )}
      <div className="mt-3 flex flex-col gap-2">
        <ErrorAlert error={invite.error} />
        {invite.isSuccess && <Alert kind="success">Invitación enviada.</Alert>}
        <ErrorAlert error={act.error} />
      </div>
      {invitations.length > 0 && (
        <ul className="mt-4 flex flex-col divide-y divide-border-subtle border-t border-border-subtle">
          {invitations.map((inv) => (
            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="truncate">{inv.email}</div>
                <div className="text-xs text-text-muted">Pendiente · vence {formatDate(inv.expiresAt)}</div>
              </div>
              <div className="flex gap-2">
                <Button variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: inv.id, action: "resend" })}>Reenviar</Button>
                <Button variant="danger" disabled={act.isPending} onClick={() => confirm(`¿Revocar la invitación a ${inv.email}?`) && act.mutate({ id: inv.id, action: "revoke" })}>Revocar</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
