import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MELI_ID_TYPE_LABEL, parseMeliUrl } from "@wim/shared";
import { api, formatPrice, timeAgo, type TrackedProduct } from "../lib/api";
import { Alert, Badge, Button, Card, ErrorAlert, Field } from "./ui";

/** Monitor de precios: los productos de Mercado Libre que ve el cliente (carga el asesor). */
export function ProductsCard({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const key = ["company-products", companyId];
  const list = useQuery({ queryKey: key, queryFn: () => api<{ products: TrackedProduct[] }>(`/companies/${companyId}/products`).then((r) => r.products) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const preview = url.trim() ? parseMeliUrl(url) : null;
  const add = useMutation({
    mutationFn: () => api(`/companies/${companyId}/products`, { body: { title, url } }),
    onSuccess: () => {
      setTitle("");
      setUrl("");
      refresh();
    },
  });
  const change = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) => api(`/products/${id}`, { method: "PATCH", body }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/products/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };
  const products = list.data ?? [];

  return (
    <Card label="Monitor de precios" title="Productos de Mercado Libre">
      <p className="text-sm text-text-muted">
        El cliente ve estos productos con el último precio. El precio lo trae Make automáticamente; no hace falta cargarlo.
      </p>

      <form className="mt-4 grid gap-3 md:grid-cols-[1fr_2fr_auto] md:items-start" onSubmit={submit}>
        <Field label="Título" required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Malbec Gran Enemigo x3" />
        <div className="flex flex-col gap-1">
          <Field label="Link de la publicación" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.mercadolibre.com.ar/…" />
          {preview &&
            (preview.ok ? (
              <span className="text-xs text-text-muted">{MELI_ID_TYPE_LABEL[preview.meliIdType]} · {preview.meliId}</span>
            ) : (
              <span className="text-xs text-danger">{preview.error}</span>
            ))}
        </div>
        <Button type="submit" className="md:mt-6" disabled={add.isPending || (preview !== null && !preview.ok)}>Agregar</Button>
      </form>
      <div className="mt-3 flex flex-col gap-2">
        <ErrorAlert error={add.error} />
        <ErrorAlert error={change.error} />
        <ErrorAlert error={remove.error} />
      </div>

      <div className="mt-4">
        {list.isLoading ? (
          <p className="text-text-muted">Cargando…</p>
        ) : list.error ? (
          <ErrorAlert error={list.error} onRetry={() => list.refetch()} />
        ) : !products.length ? (
          <Alert kind="info">Todavía no hay productos. Agregá el primero con el título y el link de la publicación.</Alert>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle border-t border-border-subtle">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <a href={p.url} target="_blank" rel="noreferrer" className="hover:underline">{p.title}</a>
                    {!p.active && <Badge>Pausado</Badge>}
                    {p.priceSource === "test" && <Badge tone="primary">Precio de prueba</Badge>}
                    {p.status === "error" && <Badge tone="danger">Error</Badge>}
                  </div>
                  <div className="text-xs text-text-muted">
                    {MELI_ID_TYPE_LABEL[p.meliIdType]} {p.meliId} · {p.status === "pending" ? "sin consultar todavía" : `consultado ${timeAgo(p.checkedAt)}`}
                  </div>
                  {p.status === "error" && p.lastError && <div className="mt-1 text-xs text-danger">{p.lastError}</div>}
                </div>
                <div className="text-lg font-bold tabular-nums">{formatPrice(p.price, p.currency)}</div>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    disabled={change.isPending}
                    onClick={() => {
                      const next = prompt("Nuevo título", p.title)?.trim();
                      if (next && next !== p.title) change.mutate({ id: p.id, body: { title: next } });
                    }}
                  >
                    Renombrar
                  </Button>
                  <Button variant="ghost" disabled={change.isPending} onClick={() => change.mutate({ id: p.id, body: { active: !p.active } })}>
                    {p.active ? "Pausar" : "Reanudar"}
                  </Button>
                  <Button variant="danger" disabled={remove.isPending} onClick={() => confirm(`¿Borrar "${p.title}"? El cliente deja de verlo.`) && remove.mutate(p.id)}>
                    Borrar
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
