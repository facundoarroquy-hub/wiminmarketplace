import { useQuery } from "@tanstack/react-query";
import { api, formatPrice, timeAgo, type ClientProduct } from "../lib/api";
import { Alert, Badge, Card, ErrorAlert, PageTitle } from "../components/ui";

/** Vista del cliente: los productos que le cargó su asesor, con el último precio. */
export function PricesPage() {
  const list = useQuery({ queryKey: ["my-products"], queryFn: () => api<{ products: ClientProduct[] }>("/my/products").then((r) => r.products) });
  const products = list.data ?? [];
  const anyTest = products.some((p) => p.priceSource === "test");

  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Precios" title="Precios de referencia" subtitle="Publicaciones de Mercado Libre que eligió tu asesor, con su precio actual." />
      {anyTest && <Alert kind="info">Algunos precios son de prueba mientras terminamos de conectar Mercado Libre. Pronto vas a ver los reales.</Alert>}
      {list.isLoading ? (
        <p className="text-text-muted">Cargando…</p>
      ) : list.error ? (
        <ErrorAlert error={list.error} onRetry={() => list.refetch()} />
      ) : !products.length ? (
        <Alert kind="info">Tu asesor todavía no cargó productos para seguir. Si querés que siga alguno, pedíselo.</Alert>
      ) : (
        <Card>
          <ul className="flex flex-col divide-y divide-border-subtle">
            {products.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <a href={p.url} target="_blank" rel="noreferrer" className="font-semibold hover:underline">{p.title}</a>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span>{p.checkedAt ? `Actualizado ${timeAgo(p.checkedAt)}` : "Todavía sin precio"}</span>
                    {p.priceSource === "test" && <Badge tone="primary">Precio de prueba</Badge>}
                  </div>
                </div>
                <div className="text-lg font-bold tabular-nums">{formatPrice(p.price, p.currency)}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
