# WIM · Plan base del sistema

Fecha: 9 de diciembre de 2026 · Estado: validado (acceso y roles aprobados).

## 1. Estructura del repo

```
wiminmarketplace/
├── apps/
│   ├── web/       React + Vite + Tailwind. La app con login (superadmin, asesor, cliente). Deploy: Vercel.
│   └── api/       Node + Fastify + Drizzle. Deploy: Render.
├── packages/
│   ├── tokens/    theme.css: colores, tipografía, modo claro/oscuro. Lo usan la web y el manual (y se puede importar en la landing).
│   └── shared/    Roles, permisos y validaciones (zod) que comparten web y api.
├── brand/         Manual de marca (manual.html → PDF) y assets del logo.
└── docs/          Este plan y las specs de cada módulo (docs/specs/). Monitor de precios: docs/specs/monitor-precios.md.
```

Comandos (desde la raíz, con npm workspaces):

| Comando | Qué hace |
|---|---|
| `npm install` | Instala todo |
| `npm run dev:web` / `dev:api` | Levanta cada parte |
| `npm run build` | Compila todo |
| `npm run brand:pdf` | Regenera el PDF del manual |

## 2. Infraestructura

| Pieza | Dónde | Dirección actual |
|---|---|---|
| Web | Vercel (plan Hobby), root directory `apps/web`, rama de producción `main` | https://wiminmarketplace.vercel.app |
| API | Render (plan Free), servicio `wim-api`, región **Oregon**, rama `main`, definido en `render.yaml` | https://wim-api.onrender.com |
| Base de datos | Supabase (us-west-2), session pooler | — |
| Mails | Resend, por ahora desde `onboarding@resend.dev` (solo entrega a la casilla de la cuenta) | — |

- Repo: `facundoarroquy-hub/wiminmarketplace`. Se trabaja en `develop`; lo que se publica va a `main` y Vercel y Render se actualizan solos.
- La web llama a la API por `/api/*` con un rewrite de Vercel hacia Render (`apps/web/vercel.json`): la cookie de sesión es del mismo sitio y no hay problemas de CORS ni de cookies de terceros en Safari/iPhone.
- Plan Free de Render: la API se duerme tras 15 min sin uso y tarda ~1 min en volver. La web muestra una pantalla de carga mientras tanto (`WakeGate`). Para clientes reales: Render Starter y Vercel Pro (Hobby es solo uso no comercial).
- Variables de la API en Render: `DATABASE_URL`, `APP_URL` (dirección pública de la web, se usa en los links de los mails), `INGEST_API_KEY` (la usa Make), `RESEND_API_KEY`, `MAIL_FROM`, `NODE_ENV`, `NODE_VERSION`.
- Migraciones: se aplican a mano con `npm run db:migrate -w @wim/api` antes de publicar.
- **Dominio pendiente:** cuando se compre, se agrega en Vercel (Settings → Domains), se cambia `APP_URL` en Render y, para mandar mails a cualquiera, se verifica `mail.wininmarketplace.com` en Resend y se cambia `MAIL_FROM`.
- **Landing:** ya existe y vive fuera de este repo. Su botón "Ingresar" tiene que apuntar a `/login` de la web.

## 3. Roles y permisos

| Acción | Superadmin | Asesor | Cliente |
|---|:-:|:-:|:-:|
| Invitar superadmin / asesor | ✅ | – | – |
| Invitar clientes | ✅ | ✅ | – |
| Crear empresas y asignarles usuarios | ✅ | ✅ | – |
| Habilitar categorías a una empresa | ✅ | ✅ | – |
| Ver todas las empresas y clientes | ✅ | ✅ | – |
| Elevar asesor a superadmin / quitarlo | ✅ | – | – |
| Ver trazabilidad y actividad | ✅ | – | – |
| Ver el panel de métricas | ✅ | ✅ | Solo sus categorías |

- Hay un **superadmin dueño** (`is_owner`). Nadie le puede quitar el rol ni desactivarlo.
- Un usuario tiene un solo rol. "Elevar" un asesor = cambiar su rol a superadmin (queda registrado en auditoría).
- Los usuarios se **desactivan**, no se borran, para no perder su historial.

## 4. Acceso e invitaciones

1. Superadmin o asesor carga email + rol (+ empresa si es cliente).
2. Se crea una invitación con token de un solo uso, **vence a los 7 días**, y se manda el mail.
3. El invitado entra a `app/invitacion/:token`, pone nombre y contraseña, y queda activo.
4. Login único en `/login` con mail y contraseña. Según el rol, va a `/admin`, `/asesor` o `/cliente`.
5. Las invitaciones se pueden **revocar** o **reenviar**.

Seguridad: contraseñas con argon2, sesión en cookie httpOnly, límite de intentos de login y recuperación de contraseña por mail.

## 5. Métricas de mercado (Excel → Drive → Make → API)

**Formato:** Excel de Virtual Seller. **Un archivo = una categoría + un mes**, ej. `VirtualSeller.Analytics_Jardin_y_Aire_Libre_2026-12_ranking.xlsx`.
- Hojas: **Resumen** (ventas, unidades, publicaciones con ventas, precio promedio, vendedores) y seis rankings top 100: **Publicaciones, Catálogo, Vendedores, Tiendas oficiales, Marcas, Modelos**.
- Fila 1 de cada hoja: categoría y mes (`AAAA-MM`). Fila 2: encabezados. Desde la 3: datos, hasta "Powered by…".
- "incremento" al lado de Ranking = puestos ganados/perdidos; al lado de Ventas o Unidades = variación % contra el mes anterior. Vacío = nuevo en el ranking.

**Flujo:**
1. Subís el Excel a la carpeta de Drive.
2. Make detecta el archivo nuevo y lo manda entero a `POST /ingest/excel` (multipart, campo `file`, o crudo con `x-file-name`) con el header `x-api-key` (`INGEST_API_KEY`).
3. La API toma categoría y mes del **nombre del archivo** y los cruza con la fila 1 de las hojas; si no coinciden, rechaza la carga. Si la categoría no existe, la crea (después se habilita a las empresas).
4. En **una sola transacción** borra los datos de **esa categoría en ese mes** y carga los nuevos. Las demás categorías y meses no se tocan. Si algo falla no se borra nada; Make recibe 422 con el motivo.
5. Cada carga queda en `import_batches` (archivo, origen, filas, errores y avisos) y se ve en **Cargas**, donde también se puede subir un Excel a mano.

Ejemplo: el 9/12 llega Jardín de diciembre con datos al 9. El 15/12 llega otro Jardín de diciembre: reemplaza al anterior. Electro de diciembre sigue igual.

Tablas: `market_summaries` (KPIs por categoría y mes) y `market_rankings` (filas de los rankings; columnas propias de cada hoja en `data`).

## 6. Trazabilidad

- **Actividad** (`activity_events`): cada vez que un usuario entra a una sección, cuánto tiempo se quedó y qué acciones hizo (filtrar, exportar, etc.). La web lo manda sola en cada cambio de ruta. **Se guarda 2 meses** (un job diario borra lo anterior).
- **Auditoría** (`audit_log`): cambios importantes, con quién los hizo, el antes y el después: login, cambios de rol, invitaciones, altas y bajas, categorías habilitadas y cargas de Excel.
- **Panel del superadmin, con gráficos:**
  - Usuarios activos por día.
  - Visitas por sección.
  - Ranking de usuarios por uso.
  - Tiempo promedio por sección.
  - Detalle por usuario: línea de tiempo con sus secciones y acciones.
  - Filtros por rol, empresa y fechas.

## 7. Modelo de datos (borrador)

Está definido en `apps/api/src/db/schema.ts`:

`companies` · `users` · `invitations` · `sessions` · `market_categories` · `company_categories` · `import_batches` · `market_metrics` · `activity_events` · `audit_log`

## 8. UI

- Marca según `brand/WIM_Manual_de_marca.pdf`. Modo oscuro por defecto, con modo claro (botón en el header y se recuerda la elección).
- **Mobile first** en la sección cliente: KPIs en tarjetas, gráficos que se adaptan al ancho y tablas con scroll horizontal.
- Componentes: shadcn/ui adaptado a los tokens de WIM. Gráficos: Recharts con la paleta del manual.
- Español (es-AR): `$ 12,5 M`, `1,2%`, fechas `dd/mm/aaaa`.

## 9. Fases

| Fase | Contenido |
|---|---|
| **0 · Base** (hecha) | Monorepo, tokens de marca, manual corregido, esqueleto de web y API, borrador del modelo de datos |
| **1 · Acceso** (hecha) | Login, sesiones, invitaciones por mail, recuperar contraseña, superadmin dueño (seed), roles, empresas básicas, auditoría de accesos y cambios |
| **2 · Gestión** (hecha) | Detalle de empresa (usuarios, invitaciones, categorías), renombrar y activar/desactivar empresas (una empresa desactivada bloquea a sus clientes), ABM de categorías con identificador para el Excel, el cliente ve sus categorías habilitadas |
| **3 · Datos** (hecha, falta conectar Make) | Lectura del Excel de Virtual Seller, carga por Make y manual con historial y errores claros, panel de mercado mobile (KPIs y 6 rankings con buscador) para clientes y staff |
| **4 · Trazabilidad** | Tracking de secciones, tiempo y acciones; auditoría; panel con gráficos; limpieza a los 2 meses |
| **5 · Migración** | Specs de la parte de asesores existente y migración al sistema nuevo |
| **6 · Deploy** | Dominios, Vercel y Render en producción, link desde la landing existente |

## 10. Errores

Regla: todo error que vea un usuario explica qué pasó y, si se puede, qué hacer.

- La API responde siempre `{ error, code, field?, requestId }`. `error` es el texto en español que se muestra tal cual; `code` (ej. `SESSION_EXPIRED`, `USER_EXISTS`) es para la lógica del front.
- Validaciones: se dice qué campo falta o está mal ("Falta completar: email", "La contraseña tiene que tener al menos 10 caracteres").
- Errores inesperados (500): se registran completos en los logs y el usuario ve un código corto para pasarle a soporte.
- Base caída, mail que no sale, demasiados intentos, links vencidos/usados/cancelados: cada uno con su mensaje.
- Web: sin conexión, servidor caído, sesión vencida (vuelve al login con el motivo), página inexistente y pantallas que se rompen (muestran el detalle en vez de quedar en blanco).
- Excepción por seguridad: en el login no se dice si el email existe o si la contraseña está mal.
- Errores nuevos: usar los helpers de `apps/api/src/lib/errors.ts` con mensaje claro y un `code`.

## 11. Desarrollo local

1. Postgres local (o el de Supabase) en `apps/api/.env` → `DATABASE_URL`.
2. `npm run db:migrate -w @wim/api` crea las tablas.
3. `npm run seed:owner -w @wim/api -- tu@email.com "Tu nombre"` crea el superadmin dueño e imprime el link para definir la contraseña.
4. `npm run dev:api` y `npm run dev:web`. Sin `RESEND_API_KEY`, los mails (invitaciones, recuperar contraseña) se imprimen en la consola de la API.

Cambios de base de datos: se edita `apps/api/src/db/schema.ts`, después `npm run db:generate -w @wim/api` y `db:migrate`.

## 12. Decisiones pendientes

1. **Excel de ejemplo:** columnas, cómo se identifica la categoría y el mes.
2. **Auditoría:** ¿también 2 meses, o más tiempo para lo crítico (cambios de rol, invitaciones)? Recomiendo 1 año para la auditoría y 2 meses para la actividad.
3. **Dominio** definitivo.
