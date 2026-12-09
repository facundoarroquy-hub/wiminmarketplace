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
└── docs/          Este plan y las specs de cada módulo (docs/specs/).
```

Comandos (desde la raíz, con npm workspaces):

| Comando | Qué hace |
|---|---|
| `npm install` | Instala todo |
| `npm run dev:web` / `dev:api` | Levanta cada parte |
| `npm run build` | Compila todo |
| `npm run brand:pdf` | Regenera el PDF del manual |

## 2. Infraestructura

- **Base de datos:** Postgres en Supabase. Solo se usa como base de datos; la lógica de permisos vive en la API.
- **API:** Render (web service Node), región **Oregon**, la misma zona que la base (Supabase en us-west-2). Variables en `apps/api/.env.example`.
- **Web:** Vercel (root directory `apps/web`).
- **Landing:** ya existe y vive fuera de este repo. Su botón "Ingresar" apunta a `app.<dominio>/login`.
- **Dominios propuestos:** `wim.com` (landing existente), `app.wim.com` (web). La web llama a la API por `app.wim.com/api/*` con un rewrite de Vercel hacia Render. Así la cookie de sesión es del mismo sitio y no hay problemas de CORS ni de cookies de terceros en Safari/iPhone.
- **Mails:** Resend (invitaciones, recuperar contraseña).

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

## 5. Métricas de mercado (Excel → Make → API)

1. Subís el Excel al Drive (siempre con la misma estructura).
2. Make detecta el archivo nuevo, lee las filas y las manda a `POST /ingest/market-metrics` con la `x-api-key`.
3. La API valida las columnas. En **una sola transacción**: borra todos los datos del mes del Excel y carga los nuevos. Si algo falla, no se borra nada.
4. Cada carga queda registrada en `import_batches` (archivo, filas recibidas y cargadas, errores) y el superadmin la ve en el panel.

Ejemplo: el 9/12 cargás un Excel con datos del 1 al 9 de diciembre. El 15/12 subís otro con datos del 1 al 15: se borran los del 1 al 9 y quedan los del 1 al 15. Los meses anteriores no se tocan.

> Pendiente: el Excel de ejemplo, para definir las columnas de `market_metrics` y cómo se detecta el mes.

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
| **3 · Datos** | Endpoint de carga, escenario de Make, lotes de importación, panel de métricas del cliente (mobile) |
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
