import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_students_sport_rank" AS ENUM('y3', 'y2', 'y1', 'r3', 'r2', 'r1', 'kms', 'ms', 'msmk');
  CREATE TYPE "public"."enum_subscriptions_adjustments_kind" AS ENUM('freeze', 'extend', 'bonus');
  CREATE TYPE "public"."enum_announcements_kind" AS ENUM('news', 'task');
  CREATE TYPE "public"."enum_announcements_audience" AS ENUM('all', 'groups', 'students');
  CREATE TYPE "public"."enum_distances_measure" AS ENUM('time', 'time_more', 'reps', 'meters');
  ALTER TYPE "public"."enum_distances_stroke" ADD VALUE 'drill';
  ALTER TYPE "public"."enum_distances_stroke" ADD VALUE 'dryland';
  CREATE TABLE "subscriptions_adjustments" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"kind" "enum_subscriptions_adjustments_kind" DEFAULT 'freeze' NOT NULL,
  	"date" timestamp(3) with time zone NOT NULL,
  	"days" numeric,
  	"sessions" numeric,
  	"note" varchar
  );
  
  CREATE TABLE "announcements" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"kind" "enum_announcements_kind" DEFAULT 'news' NOT NULL,
  	"title" varchar NOT NULL,
  	"body" jsonb,
  	"distance_id" integer,
  	"audience" "enum_announcements_audience" DEFAULT 'all' NOT NULL,
  	"publish_at" timestamp(3) with time zone NOT NULL,
  	"until" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "announcements_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"groups_id" integer,
  	"students_id" integer
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumb_url" varchar,
  	"sizes_thumb_width" numeric,
  	"sizes_thumb_height" numeric,
  	"sizes_thumb_mime_type" varchar,
  	"sizes_thumb_filesize" numeric,
  	"sizes_thumb_filename" varchar
  );
  
  CREATE TABLE "club_info" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"rules" jsonb,
  	"competitions" jsonb,
  	"calendar" jsonb,
  	"contacts" jsonb,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "club_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"late_grace_minutes" numeric DEFAULT 0,
  	"presence_minutes" numeric DEFAULT 90,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "results" ALTER COLUMN "pool" DROP NOT NULL;
  ALTER TABLE "distances" ALTER COLUMN "length" DROP NOT NULL;
  ALTER TABLE "students" ADD COLUMN "photo_id" integer;
  ALTER TABLE "students" ADD COLUMN "rules_signed_at" timestamp(3) with time zone;
  ALTER TABLE "students" ADD COLUMN "sport_rank" "enum_students_sport_rank";
  ALTER TABLE "students" ADD COLUMN "rating_name" varchar;
  ALTER TABLE "attendances" ADD COLUMN "arrived_at" timestamp(3) with time zone;
  ALTER TABLE "attendances" ADD COLUMN "late_minutes" numeric;
  ALTER TABLE "distances" ADD COLUMN "title" varchar;
  ALTER TABLE "distances" ADD COLUMN "measure" "enum_distances_measure" DEFAULT 'time';
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "announcements_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "media_id" integer;
  ALTER TABLE "subscriptions_adjustments" ADD CONSTRAINT "subscriptions_adjustments_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."subscriptions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "announcements" ADD CONSTRAINT "announcements_distance_id_distances_id_fk" FOREIGN KEY ("distance_id") REFERENCES "public"."distances"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "announcements_rels" ADD CONSTRAINT "announcements_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "announcements_rels" ADD CONSTRAINT "announcements_rels_groups_fk" FOREIGN KEY ("groups_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "announcements_rels" ADD CONSTRAINT "announcements_rels_students_fk" FOREIGN KEY ("students_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "subscriptions_adjustments_order_idx" ON "subscriptions_adjustments" USING btree ("_order");
  CREATE INDEX "subscriptions_adjustments_parent_id_idx" ON "subscriptions_adjustments" USING btree ("_parent_id");
  CREATE INDEX "announcements_distance_idx" ON "announcements" USING btree ("distance_id");
  CREATE INDEX "announcements_publish_at_idx" ON "announcements" USING btree ("publish_at");
  CREATE INDEX "announcements_until_idx" ON "announcements" USING btree ("until");
  CREATE INDEX "announcements_updated_at_idx" ON "announcements" USING btree ("updated_at");
  CREATE INDEX "announcements_created_at_idx" ON "announcements" USING btree ("created_at");
  CREATE INDEX "announcements_rels_order_idx" ON "announcements_rels" USING btree ("order");
  CREATE INDEX "announcements_rels_parent_idx" ON "announcements_rels" USING btree ("parent_id");
  CREATE INDEX "announcements_rels_path_idx" ON "announcements_rels" USING btree ("path");
  CREATE INDEX "announcements_rels_groups_id_idx" ON "announcements_rels" USING btree ("groups_id");
  CREATE INDEX "announcements_rels_students_id_idx" ON "announcements_rels" USING btree ("students_id");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_thumb_sizes_thumb_filename_idx" ON "media" USING btree ("sizes_thumb_filename");
  ALTER TABLE "students" ADD CONSTRAINT "students_photo_id_media_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_announcements_fk" FOREIGN KEY ("announcements_id") REFERENCES "public"."announcements"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "students_photo_idx" ON "students" USING btree ("photo_id");
  CREATE INDEX "attendances_arrived_at_idx" ON "attendances" USING btree ("arrived_at");
  CREATE INDEX "distances_name_idx" ON "distances" USING btree ("name");
  CREATE INDEX "payload_locked_documents_rels_announcements_id_idx" ON "payload_locked_documents_rels" USING btree ("announcements_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "subscriptions_adjustments" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "announcements" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "announcements_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "media" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "club_info" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "club_settings" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "subscriptions_adjustments" CASCADE;
  DROP TABLE "announcements" CASCADE;
  DROP TABLE "announcements_rels" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "club_info" CASCADE;
  DROP TABLE "club_settings" CASCADE;
  ALTER TABLE "students" DROP CONSTRAINT "students_photo_id_media_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_announcements_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_media_fk";
  
  ALTER TABLE "distances" ALTER COLUMN "stroke" SET DATA TYPE text;
  DROP TYPE "public"."enum_distances_stroke";
  CREATE TYPE "public"."enum_distances_stroke" AS ENUM('freestyle', 'backstroke', 'breaststroke', 'butterfly', 'medley');
  ALTER TABLE "distances" ALTER COLUMN "stroke" SET DATA TYPE "public"."enum_distances_stroke" USING "stroke"::"public"."enum_distances_stroke";
  DROP INDEX "students_photo_idx";
  DROP INDEX "attendances_arrived_at_idx";
  DROP INDEX "distances_name_idx";
  DROP INDEX "payload_locked_documents_rels_announcements_id_idx";
  DROP INDEX "payload_locked_documents_rels_media_id_idx";
  ALTER TABLE "results" ALTER COLUMN "pool" SET NOT NULL;
  ALTER TABLE "distances" ALTER COLUMN "length" SET NOT NULL;
  ALTER TABLE "students" DROP COLUMN "photo_id";
  ALTER TABLE "students" DROP COLUMN "rules_signed_at";
  ALTER TABLE "students" DROP COLUMN "sport_rank";
  ALTER TABLE "students" DROP COLUMN "rating_name";
  ALTER TABLE "attendances" DROP COLUMN "arrived_at";
  ALTER TABLE "attendances" DROP COLUMN "late_minutes";
  ALTER TABLE "distances" DROP COLUMN "title";
  ALTER TABLE "distances" DROP COLUMN "measure";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "announcements_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "media_id";
  DROP TYPE "public"."enum_students_sport_rank";
  DROP TYPE "public"."enum_subscriptions_adjustments_kind";
  DROP TYPE "public"."enum_announcements_kind";
  DROP TYPE "public"."enum_announcements_audience";
  DROP TYPE "public"."enum_distances_measure";`)
}
