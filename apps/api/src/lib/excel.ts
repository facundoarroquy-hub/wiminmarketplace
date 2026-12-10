/**
 * Lector del Excel de Virtual Seller (un archivo = una categoría + un mes).
 *
 * Hojas: Resumen (KPIs) y seis rankings (Publicaciones, Catálogo, Vendedores, Tiendas oficiales,
 * Marcas, Modelos). En cada hoja la fila 1 dice categoría y mes ("Jardin y Aire Libre", "2026-12"),
 * la fila 2 son los encabezados y desde la 3 vienen los datos hasta "Powered by…".
 *
 * Nunca tira excepciones por datos: junta los problemas en `errors` (bloquean la carga) y
 * `warnings` (se guardan igual), con la hoja y la fila para que se puedan corregir.
 */
import ExcelJS from "exceljs";

export const RANKING_SHEETS = [
  { type: "publicaciones", sheet: "Publicaciones", nameColumn: "Título" },
  { type: "catalogo", sheet: "Catálogo", nameColumn: "Título" },
  { type: "vendedores", sheet: "Vendedores", nameColumn: "Vendedor" },
  { type: "tiendas", sheet: "Tiendas oficiales", nameColumn: "Tienda oficial" },
  { type: "marcas", sheet: "Marcas", nameColumn: "Marca" },
  { type: "modelos", sheet: "Modelos", nameColumn: "Modelo" },
] as const;

export type RankingType = (typeof RANKING_SHEETS)[number]["type"];

export type ParsedRanking = {
  type: RankingType;
  rank: number;
  rankDelta: number | null;
  name: string;
  imageUrl: string | null;
  sales: number | null;
  salesDelta: number | null;
  units: number | null;
  unitsDelta: number | null;
  salesShare: number | null;
  unitsShare: number | null;
  avgPrice: number | null;
  data: Record<string, string | number | boolean | null>;
};

export type ParsedSummary = {
  sales: number | null;
  units: number | null;
  listingsWithSales: number | null;
  avgPrice: number | null;
  sellers: number | null;
};

export type ParsedWorkbook = {
  categoryLabel: string | null;
  /** "2026-12-01" */
  period: string | null;
  summary: ParsedSummary | null;
  rankings: ParsedRanking[];
  rowsReceived: number;
  errors: string[];
  warnings: string[];
};

/** Columnas comunes que van a campos propios. El resto de las columnas van a `data`. */
const COMMON: Record<string, keyof ParsedRanking> = {
  "ranking": "rank",
  "ventas en $": "sales",
  "unidades vendidas": "units",
  "market share $": "salesShare",
  "market share unidades": "unitsShare",
  "precio promedio": "avgPrice",
  "image": "imageUrl",
};
/** "incremento" significa cosas distintas según la columna que tiene a la izquierda. */
const DELTA_OF: Partial<Record<keyof ParsedRanking, keyof ParsedRanking>> = {
  rank: "rankDelta",
  sales: "salesDelta",
  units: "unitsDelta",
};
const BOOLEAN_COLUMNS = new Set(["catálogo", "envío gratis", "full", "flex", "mercado envíos"]);
const NUMBER_COLUMNS = new Set([
  "último precio", "publicaciones con ventas", "vendedores con ventas", "vendedores profesionales",
  "premium", "clásicas", "con catálogo", "sin catálogo",
]);
const SUMMARY_LABELS: Record<string, keyof ParsedSummary> = {
  "ventas en $": "sales",
  "unidades vendidas": "units",
  "publicaciones con ventas": "listingsWithSales",
  "precio promedio": "avgPrice",
  "vendedores": "sellers",
};
const MAX_MESSAGES = 25;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
/** "Envío gratis" → "envio_gratis": clave estable para `data`. */
export const dataKey = (label: string) =>
  label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

function cellText(cell: ExcelJS.Cell): string {
  const v = cell.value;
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  return (cell.text ?? "").trim();
}

const EMPTY = new Set(["", "-", "—", "n/a", "s/d"]);

/**
 * "$ 64100000" · "10,251,100,000" · "832259.06" · "-5" → número. Vacío o "-" → null. undefined = no es número.
 * También formato argentino: "4.828.600.000" · "59.233" (miles) · "1.234,56" · "832,5" (coma decimal).
 * Un solo separador seguido de exactamente 3 dígitos ("59.233", "1,500") se toma como separador de miles.
 */
export function parseNumber(raw: string): number | null | undefined {
  const s = raw.trim();
  if (EMPTY.has(s.toLowerCase())) return null;
  let c = s.replace(/[$%\s]/g, "");
  const sign = /^[-+]/.test(c) ? c[0] : "";
  if (sign) c = c.slice(1);
  if (!/^\d[\d.,]*$/.test(c) || /[.,]$/.test(c)) return undefined;

  const hasDot = c.includes("."), hasComma = c.includes(",");
  let normalized: string;
  if (hasDot && hasComma) {
    // El último separador es el decimal; el otro, de miles.
    const dec = c.lastIndexOf(".") > c.lastIndexOf(",") ? "." : ",";
    const thou = dec === "." ? "," : ".";
    const [int = "", frac = "", ...rest] = c.split(dec);
    if (rest.length || frac.includes(thou) || !isGrouped(int, thou)) return undefined;
    normalized = `${int.split(thou).join("")}.${frac}`;
  } else if (hasDot || hasComma) {
    const sep = hasDot ? "." : ",";
    if (isGrouped(c, sep)) normalized = c.split(sep).join("");
    else if (c.split(sep).length === 2) normalized = c.replace(sep, ".");
    else return undefined;
  } else {
    normalized = c;
  }
  return Number(sign + normalized);
}

/** "4.828.600.000" con sep "." → true: grupos de 3 dígitos después del primero. */
const isGrouped = (s: string, sep: string) => {
  if (!s.includes(sep)) return /^\d+$/.test(s);
  const [first = "", ...groups] = s.split(sep);
  return /^\d{1,3}$/.test(first) && groups.every((g) => /^\d{3}$/.test(g));
};

function parseBool(raw: string): boolean | null | undefined {
  const s = norm(raw);
  if (EMPTY.has(s)) return null;
  if (s === "si" || s === "sí") return true;
  if (s === "no") return false;
  return undefined;
}

/** "2026-12" → "2026-12-01". */
function parsePeriod(raw: string): string | null {
  const m = raw.trim().match(/^(\d{4})-(\d{1,2})$/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${m[1]}-${String(month).padStart(2, "0")}-01`;
}

export async function parseWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  const out: ParsedWorkbook = { categoryLabel: null, period: null, summary: null, rankings: [], rowsReceived: 0, errors: [], warnings: [] };
  const err = (m: string) => { if (out.errors.length < MAX_MESSAGES) out.errors.push(m); };
  const warn = (m: string) => { if (out.warnings.length < MAX_MESSAGES) out.warnings.push(m); };

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    err("El archivo no se pudo abrir como Excel (.xlsx). Revisá que no esté dañado y que no sea .xls o .csv.");
    return out;
  }
  const sheetByName = new Map(wb.worksheets.map((ws) => [norm(ws.name), ws]));

  /** Toma categoría y mes de la fila 1 y avisa si una hoja no coincide con la primera. */
  const checkHeader = (ws: ExcelJS.Worksheet) => {
    const label = cellText(ws.getCell("A1"));
    const periodRaw = cellText(ws.getCell("B1"));
    const period = parsePeriod(periodRaw);
    if (!label || !period) {
      err(`Hoja "${ws.name}": en la fila 1 tiene que estar la categoría (A1) y el mes en formato AAAA-MM (B1). Vino "${label}" y "${periodRaw}".`);
      return;
    }
    if (out.categoryLabel === null) {
      out.categoryLabel = label;
      out.period = period;
    } else if (norm(label) !== norm(out.categoryLabel) || period !== out.period) {
      err(`Hoja "${ws.name}" dice "${label} ${periodRaw}" pero el resto del archivo es "${out.categoryLabel} ${out.period?.slice(0, 7)}". Todas las hojas tienen que ser de la misma categoría y mes.`);
    }
  };

  // --- Resumen ---
  const resumen = sheetByName.get("resumen");
  if (!resumen) {
    err('Falta la hoja "Resumen" con los totales del mes.');
  } else {
    checkHeader(resumen);
    const summary: ParsedSummary = { sales: null, units: null, listingsWithSales: null, avgPrice: null, sellers: null };
    const seen = new Set<string>();
    resumen.eachRow((row, n) => {
      if (n === 1) return;
      const key = SUMMARY_LABELS[norm(cellText(row.getCell(1)))];
      if (!key) return;
      const raw = cellText(row.getCell(2));
      const value = parseNumber(raw);
      if (value === undefined) err(`Hoja "Resumen", fila ${n}: "${cellText(row.getCell(1))}" tiene que ser un número y vino "${raw}".`);
      else summary[key] = value;
      seen.add(key);
    });
    for (const [label, key] of Object.entries(SUMMARY_LABELS)) {
      if (!seen.has(key)) warn(`Hoja "Resumen": no encontramos la fila "${label}". Ese dato va a aparecer vacío.`);
    }
    out.summary = summary;
  }

  // --- Rankings ---
  for (const def of RANKING_SHEETS) {
    const ws = sheetByName.get(norm(def.sheet));
    if (!ws) {
      warn(`Falta la hoja "${def.sheet}". Ese ranking va a quedar vacío para este mes.`);
      continue;
    }
    checkHeader(ws);

    // Encabezados (fila 2) → a qué campo va cada columna.
    type Target = { field: keyof ParsedRanking } | { data: string; kind: "bool" | "number" | "text"; label: string };
    const targets = new Map<number, Target>();
    let prevField: keyof ParsedRanking | null = null;
    ws.getRow(2).eachCell((cell, col) => {
      const label = cellText(cell);
      const h = norm(label);
      if (!h) return;
      let field: keyof ParsedRanking | undefined = COMMON[h];
      if (h === norm(def.nameColumn)) field = "name";
      if (h === "incremento") field = prevField ? DELTA_OF[prevField] : undefined;
      if (field) {
        targets.set(col, { field });
        prevField = field;
      } else {
        targets.set(col, { data: dataKey(label), label, kind: BOOLEAN_COLUMNS.has(h) ? "bool" : NUMBER_COLUMNS.has(h) ? "number" : "text" });
        prevField = null;
      }
    });
    const fields = new Set([...targets.values()].flatMap((t) => ("field" in t ? [t.field] : [])));
    const missing = [["rank", "Ranking"], ["name", def.nameColumn], ["sales", "Ventas en $"], ["units", "Unidades vendidas"]]
      .filter(([f]) => !fields.has(f as keyof ParsedRanking)).map(([, label]) => `"${label}"`);
    if (missing.length) {
      err(`Hoja "${def.sheet}": faltan las columnas ${missing.join(", ")} en la fila 2.`);
      continue;
    }

    const seenRanks = new Set<number>();
    for (let n = 3; n <= ws.rowCount; n++) {
      const row = ws.getRow(n);
      const first = cellText(row.getCell(1));
      if (!first || /^powered by/i.test(first)) continue;

      const item: ParsedRanking = {
        type: def.type, rank: 0, rankDelta: null, name: "", imageUrl: null, sales: null, salesDelta: null,
        units: null, unitsDelta: null, salesShare: null, unitsShare: null, avgPrice: null, data: {},
      };
      let rowOk = true;
      for (const [col, t] of targets) {
        const raw = cellText(row.getCell(col));
        if ("field" in t) {
          if (t.field === "name") item.name = raw;
          else if (t.field === "imageUrl") item.imageUrl = /^https?:\/\//i.test(raw) ? raw : null;
          else {
            const v = parseNumber(raw);
            if (v === undefined) {
              err(`Hoja "${def.sheet}", fila ${n}: la columna "${cellText(ws.getRow(2).getCell(col))}" tiene que ser un número y vino "${raw}".`);
              rowOk = false;
            } else (item[t.field] as number | null) = v;
          }
        } else if (t.kind === "bool") {
          const v = parseBool(raw);
          item.data[t.data] = v === undefined ? raw : v;
        } else if (t.kind === "number") {
          const v = parseNumber(raw);
          item.data[t.data] = v === undefined ? raw : v;
        } else {
          item.data[t.data] = EMPTY.has(raw.toLowerCase()) ? null : raw;
        }
      }
      if (!rowOk) continue;
      if (!Number.isInteger(item.rank) || item.rank < 1) {
        err(`Hoja "${def.sheet}", fila ${n}: el "Ranking" tiene que ser un número entero mayor a 0 y vino "${first}".`);
        continue;
      }
      if (seenRanks.has(item.rank)) {
        err(`Hoja "${def.sheet}", fila ${n}: el puesto ${item.rank} está repetido.`);
        continue;
      }
      if (!item.name) {
        warn(`Hoja "${def.sheet}", fila ${n}: el puesto ${item.rank} no tiene "${def.nameColumn}". Lo guardamos como "(sin nombre)".`);
        item.name = "(sin nombre)";
      }
      if (item.rankDelta !== null) item.rankDelta = Math.round(item.rankDelta);
      seenRanks.add(item.rank);
      out.rankings.push(item);
      out.rowsReceived++;
    }
    if (seenRanks.size === 0) warn(`La hoja "${def.sheet}" no tiene filas con datos.`);
  }

  if (!out.categoryLabel && out.errors.length === 0) {
    err("No encontramos la categoría ni el mes en la fila 1 de ninguna hoja.");
  }
  if (out.rankings.length === 0 && !out.summary && out.errors.length === 0) {
    err("El archivo no tiene datos para cargar.");
  }
  return out;
}
