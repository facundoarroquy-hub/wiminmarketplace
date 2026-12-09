import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, formatDate, formatPeriod, plural, type ImportResult, type ImportRow } from "../lib/api";
import { Alert, Badge, Button, Card, ErrorAlert, PageTitle } from "../components/ui";

function StatusBadge({ row }: { row: ImportRow }) {
  if (row.status === "failed") return <Badge tone="danger">Con errores</Badge>;
  if (row.status === "processing") return <Badge>Procesando</Badge>;
  return row.current ? <Badge tone="success">Vigente</Badge> : <Badge>Reemplazada</Badge>;
}

function ImportItem({ row }: { row: ImportRow }) {
  const [open, setOpen] = useState(false);
  const messages = [...(row.errors ?? []), ...(row.warnings ?? [])];
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{row.category ?? "Sin categoría"}</span>
            {row.period && <span className="text-sm text-text-muted">{formatPeriod(row.period)}</span>}
            <StatusBadge row={row} />
          </div>
          <div className="mt-1 break-all text-xs text-text-muted">
            {formatDate(row.createdAt)} · {row.source === "make" ? "Make" : `Subido por ${row.uploadedBy ?? "—"}`}
            {row.fileName && <> · {row.fileName}</>}
            {row.status === "completed" && <> · {plural(row.rowsInserted, "fila", "filas")}</>}
          </div>
        </div>
        {messages.length > 0 && (
          <Button variant="ghost" onClick={() => setOpen((v) => !v)}>
            {open ? "Ocultar" : row.errors?.length ? `Ver ${plural(row.errors.length, "error", "errores")}` : `Ver ${plural(messages.length, "aviso", "avisos")}`}
          </Button>
        )}
      </div>
      {open && (
        <ul className="flex flex-col gap-1 rounded-md bg-surface-2 p-3 text-xs">
          {row.errors?.map((m) => <li key={m} className="text-danger">• {m}</li>)}
          {row.warnings?.map((m) => <li key={m} className="text-warning">• {m}</li>)}
        </ul>
      )}
    </li>
  );
}

export function ImportsPage() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const imports = useQuery({ queryKey: ["imports"], queryFn: () => api<{ imports: ImportRow[] }>("/imports").then((r) => r.imports) });
  const upload = useMutation({
    mutationFn: (f: File) => {
      const form = new FormData();
      form.append("file", f);
      return api<ImportResult>("/imports", { body: form });
    },
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = "";
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["imports"] });
      qc.invalidateQueries({ queryKey: ["market"] });
      qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (file) upload.mutate(file);
  };
  const done = upload.data;

  return (
    <div className="flex flex-col gap-6">
      <PageTitle
        crumb="Cargas"
        title="Cargas de Excel"
        subtitle="Cada Excel trae una categoría y un mes, y reemplaza los datos de esa categoría en ese mes. Las demás no se tocan."
      />

      <Card label="Subir a mano" title="Cargar un Excel">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            ref={input}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); upload.reset(); }}
            className="block w-full text-sm text-text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:font-semibold file:text-text"
          />
          <p className="text-xs text-text-muted">
            El mismo formato que llega desde Make (Virtual Seller): hojas Resumen, Publicaciones, Catálogo, Vendedores, Tiendas oficiales, Marcas y Modelos. Máximo 20 MB.
          </p>
          <ErrorAlert error={upload.error} />
          {done && (
            <Alert kind="success">
              Listo: {done.category} de {formatPeriod(done.period)} quedó cargado con {plural(done.rowsInserted, "fila", "filas")}.
              {done.warnings.length > 0 && ` Avisos: ${done.warnings.join(" ")}`}
            </Alert>
          )}
          <div>
            <Button type="submit" disabled={!file || upload.isPending}>{upload.isPending ? "Cargando…" : "Cargar Excel"}</Button>
          </div>
        </form>
      </Card>

      <Card label="Historial" title={imports.data ? plural(imports.data.length, "carga", "cargas") : "Cargas"}>
        {imports.isLoading ? (
          <p className="text-text-muted">Cargando…</p>
        ) : imports.error ? (
          <ErrorAlert error={imports.error} onRetry={() => imports.refetch()} />
        ) : !imports.data?.length ? (
          <p className="text-text-muted">Todavía no llegó ningún Excel. Subí uno a mano o esperá a que lo mande Make.</p>
        ) : (
          <ul className="divide-y divide-border">
            {imports.data.map((row) => <ImportItem key={row.id} row={row} />)}
          </ul>
        )}
      </Card>
    </div>
  );
}
