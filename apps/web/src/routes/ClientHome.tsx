import { useQuery } from "@tanstack/react-query";
import { Card, ErrorAlert, PageTitle } from "../components/ui";
import { useMe } from "../lib/auth";
import { api } from "../lib/api";

type MyCompany = {
  company: { id: string; name: string } | null;
  categories: { id: string; name: string; slug: string; description: string | null }[];
};

export function ClientHome() {
  const { data: me } = useMe();
  const mine = useQuery({ queryKey: ["me", "company"], queryFn: () => api<MyCompany>("/me/company") });
  const first = me?.name?.split(" ")[0];

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        crumb={mine.data?.company?.name ?? "Mercado"}
        title="Panel de mercado"
        subtitle={`Hola${first ? `, ${first}` : ""}. Acá vas a ver las métricas de las categorías habilitadas para tu empresa.`}
      />
      {mine.isLoading ? (
        <p className="text-text-muted">Cargando…</p>
      ) : mine.error ? (
        <ErrorAlert error={mine.error} onRetry={() => mine.refetch()} />
      ) : !mine.data?.categories.length ? (
        <Card label="Sin categorías">
          <p className="text-text-muted">Todavía no tenés categorías habilitadas. Tu asesor las activa desde su panel.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {mine.data.categories.map((c) => (
            <Card key={c.id} label="Categoría" title={c.name}>
              <p className="text-sm text-text-muted">{c.description ?? "Las métricas aparecen cuando se cargue el primer Excel."}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
