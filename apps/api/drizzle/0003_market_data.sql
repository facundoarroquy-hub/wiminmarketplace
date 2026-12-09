CREATE TYPE "public"."ranking_type" AS ENUM('publicaciones', 'catalogo', 'vendedores', 'tiendas', 'marcas', 'modelos');--> statement-breakpoint
CREATE TABLE "market_rankings" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"category_id" uuid NOT NULL,
	"period" date NOT NULL,
	"type" "ranking_type" NOT NULL,
	"rank" integer NOT NULL,
	"rank_delta" integer,
	"name" text NOT NULL,
	"image_url" text,
	"sales" double precision,
	"sales_delta" double precision,
	"units" double precision,
	"units_delta" double precision,
	"sales_share" double precision,
	"units_share" double precision,
	"avg_price" double precision,
	"data" jsonb NOT NULL,
	"import_batch_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "market_rankings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "market_summaries" (
	"category_id" uuid NOT NULL,
	"period" date NOT NULL,
	"sales" double precision,
	"units" double precision,
	"listings_with_sales" double precision,
	"avg_price" double precision,
	"sellers" double precision,
	"import_batch_id" uuid NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "market_summaries_category_id_period_pk" PRIMARY KEY("category_id","period")
);
--> statement-breakpoint
ALTER TABLE "market_summaries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "import_batches" ALTER COLUMN "period" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN "category_label" text;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN "uploaded_by" uuid;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN "warnings" jsonb;--> statement-breakpoint
ALTER TABLE "market_rankings" ADD CONSTRAINT "market_rankings_category_id_market_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."market_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_rankings" ADD CONSTRAINT "market_rankings_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_summaries" ADD CONSTRAINT "market_summaries_category_id_market_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."market_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "market_summaries" ADD CONSTRAINT "market_summaries_import_batch_id_import_batches_id_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "market_rankings_lookup_idx" ON "market_rankings" USING btree ("category_id","period","type","rank");--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_category_id_market_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."market_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "import_batches_created_idx" ON "import_batches" USING btree ("created_at");