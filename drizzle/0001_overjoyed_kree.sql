ALTER TABLE "favourite_chargers" DROP CONSTRAINT "favourite_chargers_user_id_charger_id_pk";--> statement-breakpoint
ALTER TABLE "favourite_chargers" ADD COLUMN "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "favourite_chargers_user_charger_idx" ON "favourite_chargers" USING btree ("user_id","charger_id");