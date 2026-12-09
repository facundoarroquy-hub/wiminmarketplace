import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CAN_INVITE, type Role } from "@wim/shared";
import { api, formatDate, roleLabel, type Company, type Invitation, plural } from "../lib/api";
import { useMe } from "../lib/auth";
import { Alert, ErrorAlert, Badge, Button, Card, Field, PageTitle, Select } from "../components/ui";

export function InvitationsPage() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const allowed = me ? CAN_INVITE[me.role] : [];
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(allowed.includes("asesor") ? "asesor" : "cliente");
  const [companyId, setCompanyId] = useState("");

  const invitations = useQuery({ queryKey: ["invitations"], queryFn: () => api<{ invitations: Invitation[] }>("/invitations").then((r) => r.invitations) });
  const companies = useQuery({ queryKey: ["companies"], queryFn: () => api<{ companies: Company[] }>("/companies").then((r) => r.companies) });

  const invite = useMutation({
    mutationFn: () => api("/invitations", { body: { email, role, companyId: role === "cliente" ? companyId : undefined } }),
    onSuccess: () => {
      setEmail("");
      qc.invalidateQueries({ queryKey: ["invitations"] });
    },
  });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "revoke" | "resend" }) => api(`/invitations/${id}/${action}`, { body: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invitations"] }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    invite.mutate();
  };
  const activeCompanies = (companies.data ?? []).filter((c) => c.active);

  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Invitaciones" title="Invitaciones" subtitle="El acceso es solo por invitación. Los links vencen a los 7 días." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card label="Nueva invitación" title="Invitar a alguien">
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Field label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {allowed.length > 1 && (
              <Select label="Rol" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {allowed.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
              </Select>
            )}
            {role === "cliente" && (
              companies.error ? (
                <ErrorAlert error={companies.error} onRetry={() => companies.refetch()} />
              ) : activeCompanies.length ? (
                <Select label="Empresa" required value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                  <option value="" disabled>Elegí una empresa</option>
                  {activeCompanies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              ) : (
                <Alert kind="info">Primero creá una empresa en la sección Empresas.</Alert>
              )
            )}
            <ErrorAlert error={invite.error} />
            {invite.isSuccess && <Alert kind="success">Invitación enviada.</Alert>}
            <Button type="submit" disabled={invite.isPending || (role === "cliente" && !companyId)}>Enviar invitación</Button>
          </form>
        </Card>

        <Card label="Pendientes" title={plural(invitations.data?.length ?? 0, "invitación sin aceptar", "invitaciones sin aceptar")}>
          {act.error && <div className="mb-3"><ErrorAlert error={act.error} /></div>}
          {invitations.isLoading ? (
            <p className="text-text-muted">Cargando…</p>
          ) : invitations.error ? (
            <ErrorAlert error={invitations.error} onRetry={() => invitations.refetch()} />
          ) : !invitations.data?.length ? (
            <p className="text-text-muted">No hay invitaciones pendientes.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle">
              {invitations.data.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{inv.email}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                      <Badge tone={inv.role === "cliente" ? "neutral" : "primary"}>{roleLabel[inv.role]}</Badge>
                      {inv.companyName && <span>{inv.companyName}</span>}
                      <span>Vence {formatDate(inv.expiresAt)}</span>
                    </div>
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
      </div>
    </div>
  );
}
