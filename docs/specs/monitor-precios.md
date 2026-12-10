# Monitor de precios de Mercado Libre

Fecha: 9 de diciembre de 2026 · Estado: en construcción (falta la fuente real de precios).

## Qué hace

Cada asesor carga, para cada empresa cliente, una lista de publicaciones de Mercado Libre de referencia (título + link). Make consulta el precio de cada una y se lo devuelve a WIM. El cliente ve su lista con el precio actual.

- El asesor **no** carga precios: el precio lo pone solo Make.
- La cantidad de productos por empresa es libre.
- Se guarda **solo el último precio**, sin historial (términos de Mercado Libre, cláusula 2.2.1.3: copias intermedias limitadas).
- Nada de scraping (términos, cláusula 7.6). La fuente es la API oficial: `GET /items/{MLA…}/sale_price?context=channel_marketplace`.

## Estado de la fuente

La app de Mercado Libre todavía no está aprobada (la solicitud tarda hasta 10 días). Mientras tanto, Make devuelve **precios de prueba** (`source: "test"`) y el cliente los ve marcados como "Precio de prueba". Cuando llegue el token, solo cambia el bloque del escenario que consigue el precio: WIM no cambia.

## Datos: `tracked_products`

| Campo | Qué es |
|---|---|
| `company_id` | Empresa cliente dueña de la lista |
| `title` | Nombre que pone el asesor |
| `url` | Link limpio (sin `?` ni `#`) |
| `meli_id` / `meli_id_type` | ID sacado del link: `item` (`MLA123…`), `user_product` (`MLAU…`, links `/up/`) o `catalog_product` (links `/p/`) |
| `active` | Si Make lo consulta y el cliente lo ve |
| `price`, `currency`, `price_source` | Último precio, moneda y origen (`test` o `meli`) |
| `status`, `last_error`, `checked_at` | Resultado de la última consulta: `pending`, `ok` o `error` con el motivo |

Un mismo `meli_id` no se puede repetir dentro de una empresa.

## Links que se aceptan

Solo de `mercadolibre.com.ar`. El ID se saca del link al guardarlo; si no tiene uno, se rechaza explicando qué copiar. Los links cortos (`meli.la`) se rechazan: hay que abrirlos y copiar la dirección completa.

Solo los `item` se pueden consultar directo con `sale_price`. Los `user_product` y `catalog_product` necesitan un paso más que se define cuando haya token. Hasta entonces Make los marca con error explicando eso.

## API

Staff (superadmin y asesor):
- `GET /companies/:id/products`: lista de la empresa.
- `POST /companies/:id/products` `{ title, url }`: alta.
- `PATCH /products/:id` `{ title?, active? }`: editar o pausar.
- `DELETE /products/:id`: borrar.

Cliente:
- `GET /my/products`: los productos activos de su empresa.

Make (header `x-api-key` = `INGEST_API_KEY`, la misma de los Excel):
- `GET /ingest/products`: productos activos de empresas activas, para consultar.
- `POST /ingest/prices`: resultados. Acepta uno solo o `{ results: [...] }`:
  - ok: `{ productId, status: "ok", price, currency, source }`
  - error: `{ productId, status: "error", error }` (el texto lo ve el asesor)

## Escenario de Make

Guía paso a paso para armarlo: [monitor-precios-make.md](monitor-precios-make.md).


1. **Despertar la API:** `GET https://wim-api.onrender.com/health`, con el timeout en el máximo y un reintento. Render Free tarda cerca de 1 minuto en levantar.
2. `GET /ingest/products`.
3. Por cada producto:
   - **Ahora:** precio de prueba.
   - **Con token:** `sale_price` si es `item`; error explicativo si no.
4. `POST /ingest/prices`.
5. Una vez por día alcanza.

Cuando esté la API: Make renueva el token con el refresh token, que es de un solo uso. Tiene que haber un único lugar que lo renueve.
