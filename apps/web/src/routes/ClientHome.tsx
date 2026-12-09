import { Card, PageTitle } from "../components/ui";
import { useMe } from "../lib/auth";

export function ClientHome() {
  const { data: me } = useMe();
  return (
    <div className="flex flex-col gap-6">
      <PageTitle crumb="Mercado" title="Panel de mercado" subtitle={`Hola${me?.name ? `, ${me.name.split(" ")[0]}` : ""}. Acá vas a ver las métricas de tus categorías.`} />
      <Card label="Próximamente">
        <p className="text-text-muted">Las métricas se activan en la Fase 3, cuando conectemos la carga de Excel desde Make.</p>
      </Card>
    </div>
  );
}
