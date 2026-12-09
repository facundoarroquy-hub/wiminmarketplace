import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { api, formatDate, type Company, plural } from "../lib/api";
import { Badge, Button, Card, ErrorAlert, Field, PageTitle } from "../components/ui";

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
        <Card label="Listado" title={plural(companies.data?.length ?? 0, "empresa", "empresas")}>
          {companies.isLoading ? (
            <p className="text-text-muted">Cargando…</p>
          ) : companies.error ? (
            <ErrorAlert error={companies.error} onRetry={() => companies.refetch()} />
          ) : !companies.data?.length ? (
            <p className="text-text-muted">Todavía no hay empresas.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle">
              {companies.data.map((c) => (
                <li key={c.id}>
                  <Link to={c.id} className="-mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-3 hover:bg-surface-2">
                    <span className="flex items-center gap-2 font-semibold">
                      {c.name}
                      {!c.active && <Badge tone="danger">Desactivada</Badge>}
                    </span>
                    <span className="text-sm text-text-muted">
                      {c.userCount} {c.userCount === 1 ? "usuario" : "usuarios"} · {c.categoryCount} {c.categoryCount === 1 ? "categoría" : "categorías"} · {formatDate(c.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
