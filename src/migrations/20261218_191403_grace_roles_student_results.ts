import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_results_source" AS ENUM('coach', 'student');
  CREATE TYPE "public"."enum_users_role" AS ENUM('admin', 'staff');
  ALTER TABLE "subscriptions" ADD COLUMN "grace_days" numeric;
  ALTER TABLE "subscriptions" ADD COLUMN "sessions_used_before" numeric DEFAULT 0;
  ALTER TABLE "results" ADD COLUMN "approved" boolean DEFAULT true;
  ALTER TABLE "results" ADD COLUMN "source" "enum_results_source" DEFAULT 'coach';
  ALTER TABLE "subscription_plans" ADD COLUMN "grace_days" numeric DEFAULT 10 NOT NULL;
  ALTER TABLE "users" ADD COLUMN "role" "enum_users_role" DEFAULT 'admin' NOT NULL;
  ALTER TABLE "club_settings" ADD COLUMN "student_results_auto_approve" boolean DEFAULT false;
  CREATE INDEX "results_approved_idx" ON "results" USING btree ("approved");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "results_approved_idx";
  ALTER TABLE "subscriptions" DROP COLUMN "grace_days";
  ALTER TABLE "subscriptions" DROP COLUMN "sessions_used_before";
  ALTER TABLE "results" DROP COLUMN "approved";
  ALTER TABLE "results" DROP COLUMN "source";
  ALTER TABLE "subscription_plans" DROP COLUMN "grace_days";
  ALTER TABLE "users" DROP COLUMN "role";
  ALTER TABLE "club_settings" DROP COLUMN "student_results_auto_approve";
  DROP TYPE "public"."enum_results_source";
  DROP TYPE "public"."enum_users_role";`)
}
