"use server";

import { revalidatePath } from "next/cache";

import { isDayKey, toDayKey } from "@/modules/admin/lib/crm";
import { loadClubSettings } from "@/modules/admin/lib/gameData";
import { MEASURE_HINT, parseResultValue, toMeasure } from "@/modules/admin/lib/swim";

import { getStudentByToken } from "./getCabinet";

export type ResultFormState = { ok: boolean; message: string } | null;

/** Сколько результатов ученика может одновременно ждать проверки. */
const MAX_PENDING = 60;
/** Сколько результатов ученик может отправить за сутки. */
const MAX_PER_DAY = 40;
const EARLIEST_DAY = "2000-01-01";

const fail = (message: string): ResultFormState => ({ ok: false, message });

/**
 * Ученик сам добавляет свой результат из кабинета (по токену личной ссылки).
 * Результат помечается «внёс ученик» и, если в настройках секции не включено иное,
 * ждёт проверки тренером — до неё не попадает в рейтинг, награды и динамику.
 */
export const submitResult = async (
  token: string,
  _prev: ResultFormState,
  form: FormData,
): Promise<ResultFormState> => {
  const found = await getStudentByToken(token);
  if (!found) return fail("Ссылка не работает — попросите у тренера новую");
  const { payload, student } = found;

  const distanceId = Number(form.get("distance"));
  const valueText = String(form.get("value") ?? "").trim();
  const day = String(form.get("date") ?? "");
  const pool = form.get("pool") === "50" ? "50" : "25";
  const kind = form.get("kind") === "competition" ? "competition" : "training";
  const comment = String(form.get("comment") ?? "").trim().slice(0, 200);
  const today = toDayKey(new Date());

  if (!Number.isInteger(distanceId) || distanceId <= 0) return fail("Выберите дисциплину");
  const distance = await payload
    .findByID({ collection: "distances", id: distanceId, depth: 0 })
    .catch(() => null);
  if (!distance || distance.isActive === false) return fail("Такой дисциплины нет — выберите другую");

  const measure = toMeasure(distance.measure);
  const value = parseResultValue(valueText, measure);
  if (!value) return fail(`Не понял результат. ${MEASURE_HINT[measure]}`);

  if (!isDayKey(day) || day > today || day < EARLIEST_DAY) {
    return fail("Укажите дату не позже сегодняшней");
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const [pending, lastDay, duplicates, settings] = await Promise.all([
    payload.count({
      collection: "results",
      where: { student: { equals: student.id }, approved: { equals: false } },
    }),
    payload.count({
      collection: "results",
      where: {
        student: { equals: student.id },
        source: { equals: "student" },
        createdAt: { greater_than_equal: since },
      },
    }),
    payload.find({
      collection: "results",
      where: {
        student: { equals: student.id },
        distance: { equals: distanceId },
        value: { equals: value },
      },
      depth: 0,
      limit: 20,
      select: { date: true },
    }),
    loadClubSettings(payload),
  ]);
  if (pending.totalDocs >= MAX_PENDING) {
    return fail("Уже много результатов ждут проверки — подождите, пока тренер их посмотрит");
  }
  if (lastDay.totalDocs >= MAX_PER_DAY) {
    return fail("На сегодня хватит — продолжите завтра");
  }
  if (duplicates.docs.some((r) => toDayKey(r.date) === day)) {
    return fail("Такой результат за этот день уже есть");
  }

  await payload.create({
    collection: "results",
    data: {
      student: student.id,
      distance: distanceId,
      // Полдень UTC — тот же календарный день в любом поясе секции
      date: `${day}T12:00:00.000Z`,
      valueText,
      pool,
      kind,
      approved: settings.studentResultsAutoApprove,
      source: "student",
      notes: comment ? `Комментарий ученика: ${comment}` : null,
    },
    depth: 0,
  });

  revalidatePath(`/s/${token}`);
  return {
    ok: true,
    message: settings.studentResultsAutoApprove
      ? "Результат добавлен ✓"
      : "Отправлено тренеру на проверку ✓ После проверки результат появится в рейтинге.",
  };
};

/** Ученик удаляет свой результат, который ещё не проверен (ошибся при вводе). */
export const deletePendingResult = async (token: string, resultId: number): Promise<void> => {
  const found = await getStudentByToken(token);
  if (!found) return;
  const { payload, student } = found;

  const result = await payload
    .findByID({ collection: "results", id: resultId, depth: 0 })
    .catch(() => null);
  const ownerId = typeof result?.student === "object" ? result.student?.id : result?.student;
  if (!result || ownerId !== student.id || result.approved !== false || result.source !== "student") {
    return;
  }

  await payload.delete({ collection: "results", id: resultId });
  revalidatePath(`/s/${token}`);
};
