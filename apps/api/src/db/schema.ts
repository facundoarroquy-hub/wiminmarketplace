/**
 * Modelo de datos inicial (borrador). Ver docs/PLAN.md.
 *
 * Todas las tablas llevan .enableRLS() sin políticas: Supabase expone el schema public
 * por su API REST con la publishable key, y así nadie puede leer ni escribir por ahí.
 * Nuestra API se conecta como dueño de la base y no se ve afectada.
 * Toda tabla nueva tiene que llevar .enableRLS().
 * Las columnas de market_metrics se completan cuando tengamos el Excel de ejemplo.
 */
import {
  pgTable, pgEnum, uuid, text, timestamp, boolean, integer, bigserial, jsonb, date,
  primaryKey, index, uniqueIndex, numeric,
} from "drizzle-orm/pg-core";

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

/** Cada Excel que llega desde Make. Reemplaza todos los datos de su mes (period). */
export const importBatches = pgTable("import_batches", {
  id: uuid("id").primaryKey().defaultRandom(),
  /** Primer día del mes que cubre el Excel, ej. 2026-12-01. */
  period: date("period").notNull(),
  fileName: text("file_name"),
  source: text("source").default("make").notNull(),
  status: importStatusEnum("status").default("processing").notNull(),
  rowsReceived: integer("rows_received").default(0).notNull(),
  rowsInserted: integer("rows_inserted").default(0).notNull(),
  errors: jsonb("errors"),
  createdAt: timestamps.createdAt,
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}).enableRLS();

/** Métricas de mercado. TODO: columnas definitivas según el Excel. */
export const marketMetrics = pgTable("market_metrics", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  period: date("period").notNull(),
  date: date("date").notNull(),
  categoryId: uuid("category_id").references(() => marketCategories.id).notNull(),
  metric: text("metric").notNull(),
  value: numeric("value"),
  importBatchId: uuid("import_batch_id").references(() => importBatches.id).notNull(),
}, (t) => [index("market_metrics_period_cat_idx").on(t.period, t.categoryId)]).enableRLS();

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
