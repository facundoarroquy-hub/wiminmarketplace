# Escenario de Make: monitor de precios (modo prueba)

Guía para armar el escenario a mano en Make. Copia exportada: [../make/monitor-precios.blueprint.json](../make/monitor-precios.blueprint.json) (para importarla: Make → Create scenario → ⋯ → Import blueprint, y reemplazar `PEGAR_INGEST_API_KEY` en los módulos 2 y 4). Spec general: [monitor-precios.md](monitor-precios.md).

Mientras Mercado Libre no apruebe la app, el escenario manda **precios de prueba** (`source: "test"`) y el cliente los ve marcados como tales. Cuando llegue el token, solo se reemplaza el módulo 4 (ver "Pasar a precios reales").

## Resumen

```
[1] HTTP  GET  /health            → despierta la API (Render Free se duerme)
[2] HTTP  GET  /ingest/products   → lista de productos a consultar
[3] Iterator  products            → un bundle por producto
[4] HTTP  POST /ingest/prices     → precio (de prueba) de cada producto
```

- **Nombre:** `WIM · Monitor de precios`
- **Programación:** una vez por día, por ejemplo a las 8:00 (hora de Argentina).
- **Consumo:** 3 operaciones fijas más 1 por producto. Con 2 clientes y 10 productos son 13 por día, unas 400 por mes.

Antes de empezar, en el escenario de los Excel copiá el valor del header `x-api-key`. Es el mismo `INGEST_API_KEY` y lo vas a pegar en los módulos 2 y 4. No lo guardes en el repo ni en capturas.

## Módulo 1: despertar la API

**HTTP → Make a request**

| Campo | Valor |
|---|---|
| URL | `https://wim-api.onrender.com/health` |
| Method | GET |
| Parse response | Yes |
| Timeout | `300` (el máximo; Render tarda cerca de 1 minuto en despertar) |

Clic derecho sobre el módulo → **Add error handler → Break**, con 2 intentos y 1 minuto entre intentos. Si Render tarda más de lo normal, Make reintenta en vez de cortar.

**Resultado esperado:** status `200` y el cuerpo `{"ok": true}`.

## Módulo 2: pedir la lista de productos

**HTTP → Make a request**

| Campo | Valor |
|---|---|
| URL | `https://wim-api.onrender.com/ingest/products` |
| Method | GET |
| Headers | Name `x-api-key`, Value: la clave |
| Parse response | Yes |

**Resultado esperado:**
```json
{
  "count": 2,
  "products": [
    { "productId": "…", "meliId": "MLAU3823459167", "meliIdType": "user_product", "url": "…", "title": "Gran Enemigo x3", "companyName": "…" }
  ]
}
```

Si responde `401` con `INGEST_KEY_INVALID`, la clave está mal copiada.

Si `count` es `0`, no hay productos activos: cargá alguno desde el detalle de una empresa. Para que el escenario no siga cuando no hay nada, poné un **filtro** entre el módulo 2 y el 3: `2. Data: count` *Greater than* `0`.

## Módulo 3: recorrer los productos

**Flow Control → Iterator**

| Campo | Valor |
|---|---|
| Array | `2. Data → products` |

Hace falta haber corrido el módulo 2 al menos una vez (Run once) para que Make conozca la estructura y te deje elegir `products`.

## Módulo 4: devolver el precio (modo prueba)

**HTTP → Make a request**

| Campo | Valor |
|---|---|
| URL | `https://wim-api.onrender.com/ingest/prices` |
| Method | POST |
| Headers | Name `x-api-key`, Value: la clave |
| Body type | Raw |
| Content type | JSON (application/json) |
| Parse response | Yes |

**Request content:**
```json
{
  "productId": "{{3.productId}}",
  "status": "ok",
  "price": {{round(20000 + random * 80000)}},
  "currency": "ARS",
  "source": "test"
}
```

- `{{3.productId}}` se elige del panel de variables: Iterator → `productId`. No lo escribas a mano.
- `random` está en el panel de funciones matemáticas y da un número entre 0 y 1. El precio queda entre $20.000 y $100.000.
- `price` va **sin comillas**.

**Resultado esperado:** `{"ok": true, "updated": 1, "unknown": []}`.

Si responde `400` con `PRICES_INVALID`, el mensaje dice qué campo está mal. Lo más común es `price` con comillas o `productId` vacío.

## Probar

1. **Run once.**
2. Revisá que los 4 módulos terminen en verde y que el 4 corra una vez por producto.
3. En WIM, como asesor: los productos muestran precio, "Precio de prueba" y "consultado recién".
4. Como cliente, en **Precios**: los mismos productos con el aviso de precios de prueba.
5. Activá la programación diaria.

## Pasar a precios reales (cuando Mercado Libre apruebe la app)

Solo cambia el módulo 4, que se divide en dos:

1. **Router** con dos rutas:
   - `3.meliIdType` = `item` → **HTTP GET** `https://api.mercadolibre.com/items/{{3.meliId}}/sale_price?context=channel_marketplace`, con header `Authorization: Bearer <token>`. Después, **POST /ingest/prices** con `price` = `amount`, `currency` = `currency_id` y `source` = `"meli"`.
   - El resto (`user_product`, `catalog_product`) → **POST /ingest/prices** con `status: "error"` y `error: "Este tipo de link todavía no se puede consultar. Cargá el link de la publicación (MLA-…)."`. Se cambia cuando se resuelva cómo llegar a la publicación desde estos links.
2. **Error handler** en el GET a Mercado Libre: mandar `status: "error"` con el motivo, por ejemplo `"Mercado Libre respondió 404: la publicación no existe o fue pausada."`. Así el asesor lo ve y el último precio bueno no se pierde.
3. **Token:** un escenario aparte renueva el token con el refresh token antes de que venza (dura 6 horas). Es el **único** lugar que lo renueva, porque cada refresh token sirve una sola vez.
