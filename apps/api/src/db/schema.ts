/**
 * Modelo de datos inicial (borrador). Ver docs/PLAN.md.
 *
 * Todas las tablas llevan .enableRLS() sin políticas: Supabase expone el schema public
 * por su API REST con la publishable key, y así nadie puede leer ni escribir por ahí.
 * Nuestra API se conecta como dueño de la base y no se ve afectada.
 * Toda tabla nueva tiene que llevar .enableRLS().
 */
import {
  pgTable, pgEnum, uuid, text, timestamp, boolean, integer, bigserial, jsonb, date,
  primaryKey, index, uniqueIndex, doublePrecision,
} from "drizzle-orm/pg-core";
import { MELI_ID_TYPES } from "@wim/shared";

export const roleEnum = pgEnum("role", ["superadmin", "asesor", "cliente"]);
export const userStatusEnum = pgEnum("user_status", ["active", "disabled"]);
export const importStatusEnum = pgEnum("import_status", ["processing", "completed", "failed"]);
export const activityTypeEnum = pgEnum("activity_type", ["page_view", "page_leave", "action"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

/** Empresas cliente. Cada una tiene N usuarios con rol "cliente". */
export const companies = pgTable("companies", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  active: boolean("active").default(true).notNull(),
  createdBy: uuid("created_by"),
  ...timestamps,
}).enableRLS();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  name: text("name"),
  /** Null hasta que el usuario define su contraseña (ej. el dueño recién creado). */
  passwordHash: text("password_hash"),
  role: roleEnum("role").notNull(),
  /** Solo para rol cliente. */
  companyId: uuid("company_id").references(() => companies.id),
  /** Superadmin dueño: nadie le puede quitar el rol ni desactivarlo. */
  isOwner: boolean("is_owner").default(false).notNull(),
  status: userStatusEnum("status").default("active").notNull(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [uniqueIndex("users_email_uq").on(t.email)]).enableRLS();

export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  role: roleEnum("role").notNull(),
  companyId: uuid("company_id").references(() => companies.id),
  /** Se guarda solo el hash; el token viaja en el link del mail. */
  tokenHash: text("token_hash").notNull(),
  invitedBy: uuid("invited_by").references(() => users.id).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamps.createdAt,
}, (t) => [uniqueIndex("invitations_token_uq").on(t.tokenHash), index("invitations_email_idx").on(t.email)]).enableRLS();

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  tokenHash: text("token_hash").notNull(),
  ip: text("ip"),
  userAgent: text("user_agent"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamps.createdAt,
}, (t) => [uniqueIndex("sessions_token_uq").on(t.tokenHash), index("sessions_user_idx").on(t.userId)]).enableRLS();

/** Links para crear o recuperar la contraseña. Un solo uso, vencen en 1 hora. */
export const passwordResets = pgTable("password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamps.createdAt,
}, (t) => [uniqueIndex("password_resets_token_uq").on(t.tokenHash)]).enableRLS();

/** Categorías de mercado (vienen del Excel). */
export const marketCategories = pgTable("market_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Identificador estable: es el que viene en la columna de categoría del Excel. */
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  /** Inactiva: no se puede habilitar a nuevas empresas y los clientes dejan de verla. */
  active: boolean("active").default(true).notNull(),
  ...timestamps,
}, (t) => [uniqueIndex("market_categories_slug_uq").on(t.slug)]).enableRLS();

/** Qué categorías ve cada empresa (las habilita un asesor o superadmin). */
export const companyCategories = pgTable("company_categories", {
  companyId: uuid("company_id").references(() => companies.id).notNull(),
  categoryId: uuid("category_id").references(() => marketCategories.id).notNull(),
  enabledBy: uuid("enabled_by").references(() => users.id).notNull(),
  enabledAt: timestamp("enabled_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.companyId, t.categoryId] })]).enableRLS();

/** Tipos de ranking: una hoja del Excel de Virtual Seller cada uno. */
export const rankingTypeEnum = pgEnum("ranking_type", ["publicaciones", "catalogo", "vendedores", "tiendas", "marcas", "modelos"]);

/**
 * Cada Excel recibido (desde Make o subido a mano). Un Excel = una categoría + un mes:
 * al completarse reemplaza los datos de esa categoría en ese mes y nada más.
 * Los fallidos quedan registrados con el motivo; no tocan los datos.
 */
export const importBatches = pgTable("import_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Primer día del mes que cubre el Excel, ej. 2026-12-01. Null si no se pudo leer. */
  period: date("period"),
  categoryId: uuid("category_id").references(() => marketCategories.id),
  /** Nombre de la categoría tal como vino en el Excel. */
  categoryLabel: text("category_label"),
  fileName: text("file_name"),
  source: text("source").default("make").notNull(),
  uploadedBy: uuid("uploaded_by").references(() => users.id),
  status: importStatusEnum("status").default("processing").notNull(),
  rowsReceived: integer("rows_received").default(0).notNull(),
  rowsInserted: integer("rows_inserted").default(0).notNull(),
  errors: jsonb("errors").$type<string[]>(),
  warnings: jsonb("warnings").$type<string[]>(),
  createdAt: timestamps.createdAt,
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (t) => [index("import_batches_created_idx").on(t.createdAt)]).enableRLS();

/** Hoja "Resumen": los KPIs de una categoría en un mes. */
export const marketSummaries = pgTable("market_summaries", {
  categoryId: uuid("category_id").references(() => marketCategories.id).notNull(),
  period: date("period").notNull(),
  sales: doublePrecision("sales"),
  units: doublePrecision("units"),
  listingsWithSales: doublePrecision("listings_with_sales"),
  avgPrice: doublePrecision("avg_price"),
  sellers: doublePrecision("sellers"),
  importBatchId: uuid("import_batch_id").references(() => importBatches.id).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [primaryKey({ columns: [t.categoryId, t.period] })]).enableRLS();

/**
 * Filas de los rankings (Publicaciones, Catálogo, Vendedores, Tiendas oficiales, Marcas, Modelos).
 * Las columnas comunes van tipadas; las propias de cada hoja (Medalla, Full, GTIN…) van en data.
 */
export const marketRankings = pgTable("market_rankings", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  categoryId: uuid("category_id").references(() => marketCategories.id).notNull(),
  period: date("period").notNull(),
  type: rankingTypeEnum("type").notNull(),
  rank: integer("rank").notNull(),
  /** Posiciones ganadas (+) o perdidas (−) contra el mes anterior. Null = nuevo. */
  rankDelta: integer("rank_delta"),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  sales: doublePrecision("sales"),
  /** Variación % de ventas contra el mes anterior. */
  salesDelta: doublePrecision("sales_delta"),
  units: doublePrecision("units"),
  unitsDelta: doublePrecision("units_delta"),
  salesShare: doublePrecision("sales_share"),
  unitsShare: doublePrecision("units_share"),
  avgPrice: doublePrecision("avg_price"),
  data: jsonb("data").$type<Record<string, string | number | boolean | null>>().notNull(),
  importBatchId: uuid("import_batch_id").references(() => importBatches.id).notNull(),
}, (t) => [index("market_rankings_lookup_idx").on(t.categoryId, t.period, t.type, t.rank)]).enableRLS();

export const meliIdTypeEnum = pgEnum("meli_id_type", MELI_ID_TYPES);
export const priceStatusEnum = pgEnum("price_status", ["pending", "ok", "error"]);
export const priceSourceEnum = pgEnum("price_source", ["test", "meli"]);

/**
 * Monitor de precios (docs/specs/monitor-precios.md): publicaciones de Mercado Libre que el asesor
 * carga para una empresa. Make consulta el precio y lo devuelve; se guarda solo el último.
 */
export const trackedProducts = pgTable("tracked_products", {
  id: uuid("id").primaryKey().defaultRandom(),
  companyId: uuid("company_id").references(() => companies.id).notNull(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  meliId: text("meli_id").notNull(),
  meliIdType: meliIdTypeEnum("meli_id_type").notNull(),
  active: boolean("active").default(true).notNull(),
  price: doublePrecision("price"),
  currency: text("currency"),
  priceSource: priceSourceEnum("price_source"),
  status: priceStatusEnum("status").default("pending").notNull(),
  /** Motivo del último error, para que lo vea el asesor. */
  lastError: text("last_error"),
  checkedAt: timestamp("checked_at", { withTimezone: true }),
  createdBy: uuid("created_by").references(() => users.id),
  ...timestamps,
}, (t) => [uniqueIndex("tracked_products_company_meli_uq").on(t.companyId, t.meliId)]).enableRLS();

/** Actividad de navegación: secciones, tiempo y acciones. Retención: 2 meses. */
export const activityEvents = pgTable("activity_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  sessionId: uuid("session_id").references(() => sessions.id),
  type: activityTypeEnum("type").notNull(),
  section: text("section").notNull(),
  action: text("action"),
  durationMs: integer("duration_ms"),
  metadata: jsonb("metadata"),
  createdAt: timestamps.createdAt,
}, (t) => [index("activity_user_created_idx").on(t.userId, t.createdAt), index("activity_created_idx").on(t.createdAt)]).enableRLS();

/** Auditoría de cambios: roles, invitaciones, categorías, cargas, logins. */
export const auditLog = pgTable("audit_log", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actorId: uuid("actor_id").references(() => users.id),
  action: text("action").notNull(), // ej. "user.role_changed", "invitation.sent", "import.completed"
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  before: jsonb("before"),
  after: jsonb("after"),
  ip: text("ip"),
  userAgent: text("user_agent"),
  createdAt: timestamps.createdAt,
}, (t) => [index("audit_created_idx").on(t.createdAt), index("audit_entity_idx").on(t.entityType, t.entityId)]).enableRLS();
