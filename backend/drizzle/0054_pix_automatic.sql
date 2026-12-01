-- Pix Automático nas assinaturas da Asaas (débito mensal autorizado no banco do cliente)
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pix_auto_id" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pix_auto_status" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pix_auto_note" text;
--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN IF NOT EXISTS "pix_auto_at" timestamp with time zone;
