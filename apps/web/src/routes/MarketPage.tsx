import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import {
  api, fmt, formatDate, formatPeriod, type MarketCategory, type MarketOverview, type MarketSummary, type RankingRow, type RankingType,
} from "../lib/api";
import { useMe } from "../lib/auth";
import { Card, cx, ErrorAlert, PageTitle, Select } from "../components/ui";

const TABS: { type: RankingType; label: string }[] = [
  { type: "publicaciones", label: "Publicaciones" },
  { type: "catalogo", label: "Catálogo" },
  { type: "vendedores", label: "Vendedores" },
  { type: "tiendas", label: "Tiendas oficiales" },
  { type: "marcas", label: "Marcas" },
  { type: "modelos", label: "Modelos" },
];

const KPIS: { key: keyof Omit<MarketSummary, "updatedAt">; label: string; format: (n: number | null) => string }[] = [
  { key: "sales", label: "Ventas", format: fmt.money },
  { key: "units", label: "Unidades vendidas", format: fmt.int },
  { key: "avgPrice", label: "Precio promedio", format: fmt.money },
  { key: "listingsWithSales", label: "Publicaciones con ventas", format: fmt.int },
  { key: "sellers", label: "Vendedores", format: fmt.int },
];

function Change({ value, suffix = "%", label }: { value: number | null; suffix?: string; label?: string }) {
  if (value === null) return null;
  const up = value > 0;
  const tone = value === 0 ? "text-text-muted" : up ? "text-success" : "text-danger";
  const text = `${up ? "▲" : value < 0 ? "▼" : "="} ${Math.abs(value).toLocaleString("es-AR", { maximumFractionDigits: 1 })}${suffix ? ` ${suffix}` : ""}`;
  return <span className={cx("whitespace-nowrap text-xs font-semibold", tone)} title={label}>{text}</span>;
}

function Kpis({ summary, previous }: { summary: MarketSummary; previous: MarketSummary | null }) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
      {KPIS.map((k, i) => {
        const now = summary[k.key];
        const before = previous?.[k.key] ?? null;
        const change = now !== null && before ? ((now - before) / before) * 100 : null;
        return (
          <div key={k.key} className={cx("rounded-lg border border-border bg-surface p-3 sm:p-4", i === 0 && "col-span-2")}>
            <p className="text-xs font-semibold text-text-muted">{k.label}</p>
            <p className="mt-1 text-xl font-bold text-accent-text sm:text-2xl">{k.format(now)}</p>
            {previous && <div className="mt-1"><Change value={change} label="Contra el mes anterior" /></div>}
          </div>
        );
      })}
    </div>
  );
}

/** Línea de detalle de cada fila, según el ranking. */
function subtitle(type: RankingType, r: RankingRow): string[] {
  const d = r.data;
  const s = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));
  const parts: (string | null)[] = [];
  if (type === "publicaciones") {
    parts.push(s(d.marca), s(d.vendedor), d.full === true ? "Full" : null, d.envio_gratis === true ? "Envío gratis" : null, s(d.financiacion), s(d.exposicion));
  } else if (type === "catalogo") {
    parts.push(s(d.marca), s(d.modelo) && `Modelo ${d.modelo}`, d.vendedores_con_ventas != null ? `${d.vendedores_con_ventas} vendedores` : null);
  } else if (type === "vendedores") {
    parts.push(s(d.medalla), s(d.zona), d.premium != null ? `${d.premium}% premium` : null);
  } else if (type === "modelos") {
    parts.push(s(d.marca), d.vendedores_con_ventas != null ? `${d.vendedores_con_ventas} vendedores` : null);
  } else {
    parts.push(
      d.publicaciones_con_ventas != null ? `${fmt.int(Number(d.publicaciones_con_ventas))} publicaciones` : null,
      d.vendedores_con_ventas != null ? `${d.vendedores_con_ventas} vendedores` : null,
    );
  }
  return parts.filter((p): p is string => Boolean(p));
}

function RankDelta({ value }: { value: number | null }) {
  if (value === null) return <span className="text-[10px] font-bold uppercase text-info">Nuevo</span>;
  return <Change value={value} suffix="" label="Puestos contra el mes anterior" />;
}

function RankingList({ type, rows }: { type: RankingType; rows: RankingRow[] }) {
  const max = Math.max(...rows.map((r) => r.sales ?? 0), 1);
  return (
    <ol className="flex flex-col divide-y divide-border">
      {rows.map((r) => (
        <li key={r.rank} className="flex gap-3 py-3">
          <div className="flex w-10 shrink-0 flex-col items-center gap-0.5 pt-0.5">
            <span className="text-base font-bold text-accent-text">{r.rank}</span>
            <RankDelta value={r.rankDelta} />
          </div>
          {r.imageUrl && (
            <img src={r.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-12 w-12 shrink-0 rounded-md bg-white object-contain" />
          )}
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-sm font-semibold">{r.name}</p>
            <p className="mt-0.5 truncate text-xs text-text-muted">{subtitle(type, r).join(" · ")}</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-chart-1" style={{ width: `${((r.sales ?? 0) / max) * 100}%` }} />
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
            <span className="text-sm font-bold" title={fmt.money(r.sales)}>{fmt.moneyShort(r.sales)}</span>
            <Change value={r.salesDelta} label="Ventas contra el mes anterior" />
            <span className="text-xs text-text-muted">{fmt.int(r.units)} u.</span>
            {r.salesShare !== null && <span className="text-xs text-text-muted">{fmt.pct(r.salesShare)} share</span>}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Rankings({ categoryId, period, counts }: { categoryId: string; period: string; counts: MarketOverview["rankings"] }) {
  const available = TABS.filter((t) => counts[t.type]);
  const [tab, setTab] = useState<RankingType>(available[0]?.type ?? "publicaciones");
  const [search, setSearch] = useState("");
  const active = available.some((t) => t.type === tab) ? tab : available[0]?.type;
  const ranking = useQuery({
    queryKey: ["market", categoryId, period, active],
    queryFn: () => api<{ rows: RankingRow[] }>(`/market/${categoryId}/${period}/${active}`).then((r) => r.rows),
    enabled: Boolean(active),
  });
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q || !ranking.data) return ranking.data ?? [];
    return ranking.data.filter((r) => [r.name, ...Object.values(r.data)].some((v) => String(v ?? "").toLowerCase().includes(q)));
  }, [ranking.data, search]);

  if (!active) return <Card label="Rankings"><p className="text-text-muted">Este mes no trae rankings.</p></Card>;

  return (
    <Card label="Rankings" title="Top 100 del mes">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="tablist">
        {available.map((t) => (
          <button
            key={t.type}
            role="tab"
            aria-selected={t.type === active}
            onClick={() => setTab(t.type)}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
              t.type === active ? "border-accent bg-accent text-on-accent" : "border-border text-text-muted hover:text-text",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar por nombre, marca, vendedor…"
        aria-label="Buscar en el ranking"
        className="mt-3 w-full rounded-md border border-border bg-surface-2 px-3 py-2 text-sm placeholder:text-text-muted focus:outline-2 focus:outline-focus"
      />
      <div className="mt-2">
        {ranking.isLoading ? (
          <p className="py-6 text-text-muted">Cargando…</p>
        ) : ranking.error ? (
          <ErrorAlert error={ranking.error} onRetry={() => ranking.refetch()} />
        ) : rows.length === 0 ? (
          <p className="py-6 text-text-muted">{search ? `Nada coincide con "${search}".` : "Este ranking está vacío."}</p>
        ) : (
          <RankingList type={active} rows={rows} />
        )}
      </div>
    </Card>
  );
}

export function MarketPage() {
  const { data: me } = useMe();
  const [params, setParams] = useSearchParams();
  const categories = useQuery({
    queryKey: ["market", "categories"],
    queryFn: () => api<{ categories: MarketCategory[] }>("/market/categories").then((r) => r.categories),
  });

  const list = categories.data ?? [];
  const withData = list.filter((c) => c.periods.length);
  const category = list.find((c) => c.id === params.get("c")) ?? withData[0] ?? list[0];
  const period = category?.periods.includes(params.get("m") ?? "") ? params.get("m")! : category?.periods[0];
  const select = (c: string, m?: string) => setParams((p) => { p.set("c", c); if (m) p.set("m", m); else p.delete("m"); return p; }, { replace: true });

  const overview = useQuery({
    queryKey: ["market", category?.id, period],
    queryFn: () => api<MarketOverview>(`/market/${category!.id}/${period}`),
    enabled: Boolean(category && period),
  });

  const isClient = me?.role === "cliente";
  const first = me?.name?.split(" ")[0];

  return (
    <div className="flex flex-col gap-5">
      <PageTitle
        crumb="Mercado"
        title={category?.name ?? "Panel de mercado"}
        subtitle={isClient ? `Hola${first ? `, ${first}` : ""}. Estas son las métricas del mercado de tus categorías.` : "Las métricas que ven los clientes de cada categoría."}
      />

      {categories.isLoading ? (
        <p className="text-text-muted">Cargando…</p>
      ) : categories.error ? (
        <ErrorAlert error={categories.error} onRetry={() => categories.refetch()} />
      ) : !list.length ? (
        <Card label="Sin categorías">
          <p className="text-text-muted">
            {isClient ? "Todavía no tenés categorías habilitadas. Tu asesor las activa desde su panel." : "Todavía no hay categorías. Se crean solas al cargar el primer Excel."}
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:max-w-xl">
            <Select label="Categoría" value={category?.id} onChange={(e) => select(e.target.value)}>
              {list.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.periods.length ? "" : " (sin datos)"}</option>
              ))}
            </Select>
            <Select label="Mes" value={period ?? ""} disabled={!period} onChange={(e) => select(category!.id, e.target.value)}>
              {!period && <option value="">Sin datos</option>}
              {category?.periods.map((p) => <option key={p} value={p}>{formatPeriod(p)}</option>)}
            </Select>
          </div>

          {!period ? (
            <Card label="Sin datos">
              <p className="text-text-muted">Todavía no se cargó ningún Excel de {category?.name}. Los datos aparecen apenas llegue el primero.</p>
            </Card>
          ) : overview.isLoading ? (
            <p className="text-text-muted">Cargando…</p>
          ) : overview.error ? (
            <ErrorAlert error={overview.error} onRetry={() => overview.refetch()} />
          ) : overview.data ? (
            <>
              <div className="flex flex-col gap-2">
                <Kpis summary={overview.data.summary} previous={overview.data.previous} />
                <p className="text-xs text-text-muted">
                  {formatPeriod(period)} · actualizado el {formatDate(overview.data.summary.updatedAt)}
                  {overview.data.previous ? " · las variaciones son contra el mes anterior" : ""}
                </p>
              </div>
              <Rankings key={`${category!.id}-${period}`} categoryId={category!.id} period={period} counts={overview.data.rankings} />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
