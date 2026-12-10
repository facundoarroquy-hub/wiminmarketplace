/**
 * Links de Mercado Libre Argentina → ID que se usa con la API.
 * Lo usan la API (al guardar) y la web (para avisar antes de enviar).
 */
export const MELI_ID_TYPES = ["item", "user_product", "catalog_product"] as const;
export type MeliIdType = (typeof MELI_ID_TYPES)[number];

export type ParsedMeliUrl =
  | { ok: true; url: string; meliId: string; meliIdType: MeliIdType }
  | { ok: false; error: string };

export const MELI_ID_TYPE_LABEL: Record<MeliIdType, string> = {
  item: "Publicación",
  user_product: "Producto del vendedor",
  catalog_product: "Producto de catálogo",
};

const HOST_RE = /(^|\.)mercadolibre\.com\.ar$/i;
const SHORT_HOSTS = /^(meli\.la|mpago\.la|mercadolibre\.link)$/i;

export function parseMeliUrl(input: string): ParsedMeliUrl {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Pegá el link de la publicación." };

  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return { ok: false, error: "Eso no parece un link. Copiá la dirección completa de la publicación desde el navegador." };
  }

  if (!u.hostname.includes("."))
    return { ok: false, error: "Eso no parece un link. Copiá la dirección completa de la publicación desde el navegador." };
  if (SHORT_HOSTS.test(u.hostname))
    return { ok: false, error: "Es un link corto. Abrilo en el navegador y copiá la dirección completa que aparece arriba (empieza con mercadolibre.com.ar)." };
  if (!HOST_RE.test(u.hostname))
    return { ok: false, error: `El link es de ${u.hostname}, no de Mercado Libre Argentina. Tiene que ser de mercadolibre.com.ar.` };

  const clean = `https://${u.hostname.toLowerCase()}${u.pathname}`;
  const path = u.pathname;

  // Producto del vendedor: /…/up/MLAU123
  const up = path.match(/\/up\/(MLAU\d+)/i);
  if (up) return { ok: true, url: clean, meliId: up[1]!.toUpperCase(), meliIdType: "user_product" };

  // Variante elegida dentro de una ficha de catálogo: ?wid=MLA123 o item_id:MLA123
  const wid = u.searchParams.get("wid") ?? u.search.match(/item_id[:%3A]+(MLA\d+)/i)?.[1];
  // Catálogo: /…/p/MLA123
  const catalog = path.match(/\/p\/(MLA\d+)/i);
  if (catalog) {
    if (wid && /^MLA\d+$/i.test(wid)) return { ok: true, url: `${clean}?wid=${wid.toUpperCase()}`, meliId: wid.toUpperCase(), meliIdType: "item" };
    return { ok: true, url: clean, meliId: catalog[1]!.toUpperCase(), meliIdType: "catalog_product" };
  }

  // Publicación: articulo.mercadolibre.com.ar/MLA-123-… (a veces sin guion)
  const item = path.match(/\/(MLA)-?(\d{6,})/i);
  if (item) return { ok: true, url: clean, meliId: `MLA${item[2]}`, meliIdType: "item" };

  return {
    ok: false,
    error: "No encontramos el ID de la publicación en el link. Abrí la publicación (no una búsqueda ni una tienda) y copiá la dirección completa.",
  };
}
