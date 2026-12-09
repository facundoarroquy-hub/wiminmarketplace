import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Category, plural } from "../lib/api";
import { Badge, Button, Card, ErrorAlert, Field, PageTitle } from "../components/ui";

function CategoryRow({ category }: { category: Category }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description ?? "");
  const update = useMutation({
    mutationFn: (body: object) => api(`/categories/${category.id}`, { method: "PATCH", body }),
    onSuccess: () => {
      setEditing(false);
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });

  if (editing)
    return (
      <li className="flex flex-col gap-3 py-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
          <Field label="Descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <ErrorAlert error={update.error} />
        <div className="flex gap-2">
          <Button disabled={update.isPending} onClick={() => update.mutate({ name, description: description || null })}>Guardar</Button>
          <Button variant="ghost" onClick={() => { setEditing(false); update.reset(); }}>Cancelar</Button>
        </div>
      </li>
    );

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{category.name}</span>
          {!category.active && <Badge tone="danger">Inactiva</Badge>}
        </div>
        <div className="mt-1 text-xs text-text-muted">
          Identificador en el Excel: <code className="text-text">{category.slug}</code> · {category.companyCount} {category.companyCount === 1 ? "empresa" : "empresas"}
          {category.description && <> · {category.description}</>}
        </div>
        {update.error && <div className="mt-2"><ErrorAlert error={update.error} /></div>}
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => setEditing(true)}>Editar</Button>
        <Button
          variant={category.active ? "danger" : "ghost"}
          disabled={update.isPending}
          onClick={() => {
            if (!category.active || confirm(`¿Desactivar "${category.name}"? Los clientes que la tienen habilitada dejan de verla.`)) update.mutate({ active: !category.active });
          }}
        >
          {category.active ? "Desactivar" : "Activar"}
        </Button>
      </div>
    </li>
  );
}

export function CategoriesPage() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<{ categories: Category[] }>("/categories").then((r) => r.categories) });
  const create = useMutation({
    mutationFn: () => api("/categories", { body: { name, description: description || null } }),
    onSuccess: () => {
      setName("");
      setDescription("");
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Categorías" title="Categorías de mercado" subtitle="Las categorías que después se habilitan a cada empresa. El identificador tiene que coincidir con el que viene en el Excel." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_1fr]">
        <Card label="Nueva categoría" title="Crear categoría">
          <form className="flex flex-col gap-4" onSubmit={submit}>
            <Field label="Nombre" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} hint="El identificador se arma solo a partir del nombre." />
            <Field label="Descripción (opcional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            <ErrorAlert error={create.error} />
            <Button type="submit" disabled={create.isPending}>Crear</Button>
          </form>
        </Card>
        <Card label="Listado" title={plural(categories.data?.length ?? 0, "categoría", "categorías")}>
          {categories.isLoading ? (
            <p className="text-text-muted">Cargando…</p>
          ) : categories.error ? (
            <ErrorAlert error={categories.error} onRetry={() => categories.refetch()} />
          ) : !categories.data?.length ? (
            <p className="text-text-muted">Todavía no hay categorías.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border-subtle">
              {categories.data.map((c) => <CategoryRow key={c.id} category={c} />)}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
