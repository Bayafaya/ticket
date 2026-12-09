import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres";

/**
 * Результаты стали универсальными (время / количество раз / метры):
 * results.time -> value_text, results.time_ms -> value.
 * Написана вручную: автогенерация спрашивает «rename или create» интерактивно.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "results" RENAME COLUMN "time" TO "value_text";
  ALTER TABLE "results" RENAME COLUMN "time_ms" TO "value";
  ALTER INDEX "results_time_ms_idx" RENAME TO "results_value_idx";`);
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  ALTER INDEX "results_value_idx" RENAME TO "results_time_ms_idx";
  ALTER TABLE "results" RENAME COLUMN "value" TO "time_ms";
  ALTER TABLE "results" RENAME COLUMN "value_text" TO "time";`);
}
