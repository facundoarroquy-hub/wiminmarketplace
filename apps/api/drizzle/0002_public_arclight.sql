ALTER TABLE "market_categories" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "market_categories" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "market_categories" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;