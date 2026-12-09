import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, formatDate, type Company } from "../lib/api";
import { Alert, ErrorAlert, Button, Card, Field, PageTitle } from "../components/ui";

export function CompaniesPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const companies = useQuery({ queryKey: ["companies"], queryFn: () => api<{ companies: Company[] }>("/companies").then((r) => r.companies) });
  const create = useMutation({
    mutationFn: () => api("/companies", { body: { name } }),
    onSuccess: () => {
      setName("");
      qc.invalidateQueries({ queryKey: ["companies"] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Empresas" title="Empresas" subtitle="Cada empresa cliente puede tener todos los usuarios que necesite." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card label="Nueva empresa" title="Crear empresa">
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Field label="Nombre" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} />
            <ErrorAlert error={create.error} />
            <Button type="submit" disabled={create.isPending}>Crear</Button>
          </form>
        </Card>
        <Card label="Listado" title={`${companies.data?.length ?? 0} empresas`}>
          {companies.isLoading ? (
            <p className="text-text-muted">Cargando…</p>
          ) : companies.error ? (
            <ErrorAlert error={companies.error} onRetry={() => companies.refetch()} />
          ) : !companies.data?.length ? (
            <p className="text-text-muted">Todavía no hay empresas.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle">
              {companies.data.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-sm text-text-muted">
                    {c.userCount} {c.userCount === 1 ? "usuario" : "usuarios"} · {formatDate(c.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
