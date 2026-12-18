import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_students_gender" AS ENUM('male', 'female');
  CREATE TYPE "public"."enum_wa_points_tables_course" AS ENUM('25', '50');
  CREATE TYPE "public"."enum_wa_points_tables_gender" AS ENUM('male', 'female');
  CREATE TABLE "wa_points_tables" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"course" "enum_wa_points_tables_course" NOT NULL,
  	"gender" "enum_wa_points_tables_gender" NOT NULL,
  	"valid_from" timestamp(3) with time zone NOT NULL,
  	"free50" varchar,
  	"free100" varchar,
  	"free200" varchar,
  	"free400" varchar,
  	"free800" varchar,
  	"free1500" varchar,
  	"back50" varchar,
  	"back100" varchar,
  	"back200" varchar,
  	"breast50" varchar,
  	"breast100" varchar,
  	"breast200" varchar,
  	"fly50" varchar,
  	"fly100" varchar,
  	"fly200" varchar,
  	"im100" varchar,
  	"im200" varchar,
  	"im400" varchar
  );
  
  CREATE TABLE "wa_points" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "students" ADD COLUMN "gender" "enum_students_gender";
  ALTER TABLE "results" ADD COLUMN "wa_points" numeric;
  ALTER TABLE "wa_points_tables" ADD CONSTRAINT "wa_points_tables_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."wa_points"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "wa_points_tables_order_idx" ON "wa_points_tables" USING btree ("_order");
  CREATE INDEX "wa_points_tables_parent_id_idx" ON "wa_points_tables" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "wa_points_tables" CASCADE;
  DROP TABLE "wa_points" CASCADE;
  ALTER TABLE "students" DROP COLUMN "gender";
  ALTER TABLE "results" DROP COLUMN "wa_points";
  DROP TYPE "public"."enum_students_gender";
  DROP TYPE "public"."enum_wa_points_tables_course";
  DROP TYPE "public"."enum_wa_points_tables_gender";`)
}
