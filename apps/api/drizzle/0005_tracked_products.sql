CREATE TYPE "public"."meli_id_type" AS ENUM('item', 'user_product', 'catalog_product');--> statement-breakpoint
CREATE TYPE "public"."price_source" AS ENUM('test', 'meli');--> statement-breakpoint
CREATE TYPE "public"."price_status" AS ENUM('pending', 'ok', 'error');--> statement-breakpoint
CREATE TABLE "tracked_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"meli_id" text NOT NULL,
	"meli_id_type" "meli_id_type" NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"price" double precision,
	"currency" text,
	"price_source" "price_source",
	"status" "price_status" DEFAULT 'pending' NOT NULL,
	"last_error" text,
	"checked_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tracked_products" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tracked_products" ADD CONSTRAINT "tracked_products_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tracked_products" ADD CONSTRAINT "tracked_products_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tracked_products_company_meli_uq" ON "tracked_products" USING btree ("company_id","meli_id");