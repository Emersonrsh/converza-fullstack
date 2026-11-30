-- Preço da instância e promoções configuráveis no Painel da plataforma
CREATE TABLE IF NOT EXISTS "pricing_settings" (
  "id" integer PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
  "instance_price_brl" numeric(10, 2),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_by" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "promotions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "active" boolean NOT NULL DEFAULT true,
  "code" text,
  "discount_type" text NOT NULL,
  "discount_value" numeric(10, 2) NOT NULL,
  "duration_months" integer,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "max_redemptions" integer,
  "redemptions" integer NOT NULL DEFAULT 0,
  "min_instances" integer,
  "max_instances" integer,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "promotions_code_uq" ON "promotions" (upper("code")) WHERE "code" IS NOT NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promotion_id" uuid REFERENCES "promotions"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promo_name" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promo_type" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promo_value" numeric(10, 2);
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promo_months_left" integer;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "promo_counted" boolean NOT NULL DEFAULT false;
