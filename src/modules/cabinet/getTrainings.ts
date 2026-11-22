import "server-only";

import type { Payload } from "payload";

import {
  addDaysToKey,
  dayKeyQueryRange,
  isDayKey,
  relId,
  toDayKey,
  weekStartKey,
  WEEKDAY_OPTIONS,
} from "@/modules/admin/lib/crm";

import { getStudentByToken } from "./getCabinet";

const WEEKDAY_BY_UTC_DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const weekdayOf = (key: string) => WEEKDAY_BY_UTC_DAY[new Date(`${key}T00:00:00Z`).getUTCDay()];

const loadGroups = async (payload: Payload, groupIds: number[]) => {
  if (!groupIds.length) return new Map<number, { name: string; schedule: { weekday: string; time: string }[] }>();
  const { docs } = await payload.find({
    collection: "groups",
    where: { id: { in: groupIds } },
    depth: 0,
    pagination: false,
    select: { name: true, schedule: true },
  });
  return new Map(docs.map((g) => [g.id, { name: g.name, schedule: g.schedule ?? [] }]));
};

type LessonRow = {
  id: number;
  date: string;
  group?: number | { id: number } | null;
  hasPlan?: boolean | null;
  volume?: number | null;
  attendees?: (number | { id: number })[] | null;
};

const lessonInfo = (
  l: LessonRow,
  studentId: number,
  groups: Awaited<ReturnType<typeof loadGroups>>,
) => {
  const day = toDayKey(l.date);
  const group = groups.get(relId(l.group) as number);
  return {
    id: l.id,
    day,
    groupName: group?.name ?? "",
    time:
      group?.schedule
        .filter((s) => s.weekday === weekdayOf(day))
        .map((s) => s.time)
        .sort()[0] ?? null,
    hasPlan: Boolean(l.hasPlan),
    volume: l.volume ?? null,
    attended: (l.attendees ?? []).some((a) => relId(a) === studentId),
  };
};

/** Неделя (пн–вс) тренировок групп ученика. weekParam — любой день недели "YYYY-MM-DD". */
export const getTrainingWeek = async (token: string, weekParam?: string) => {
  const found = await getStudentByToken(token);
  if (!found) return null;
  const { payload, student, groupIds } = found;

  const today = toDayKey(new Date());
  const monday = weekStartKey(isDayKey(weekParam) ? weekParam : today);
  const sunday = addDaysToKey(monday, 6);

  const [groups, lessons] = await Promise.all([
    loadGroups(payload, groupIds),
    groupIds.length
      ? payload.find({
        collection: "lessons",
        where: { group: { in: groupIds }, date: dayKeyQueryRange(monday, sunday) },
        sort: "date",
        depth: 0,
        pagination: false,
        select: { date: true, group: true, hasPlan: true, volume: true, attendees: true },
      })
      : null,
  ]);

  const rows = (lessons?.docs ?? [])
    .map((l) => lessonInfo(l, student.id, groups))
    .filter((l) => l.day >= monday && l.day <= sunday);

  const scheduledWeekdays = new Set(
    [...groups.values()].flatMap((g) => g.schedule.map((s) => s.weekday)),
  );

  const days = Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToKey(monday, i);
    const dayLessons = rows.filter((l) => l.day === key);
    return {
      key,
      weekday: WEEKDAY_OPTIONS[i].short,
      dayNum: Number(key.slice(8, 10)),
      isToday: key === today,
      hasPlan: dayLessons.some((l) => l.hasPlan),
      attended: dayLessons.some((l) => l.attended),
      scheduled: scheduledWeekdays.has(WEEKDAY_OPTIONS[i].value),
    };
  });

  return {
    monday,
    sunday,
    prevWeek: addDaysToKey(monday, -7),
    nextWeek: addDaysToKey(monday, 7),
    isCurrentWeek: monday === weekStartKey(today),
    days,
    lessons: rows.filter((l) => l.hasPlan),
  };
};

/** План тренировки на день для групп ученика + соседние дни с планом для навигации. */
export const getTrainingDay = async (token: string, day: string) => {
  const found = await getStudentByToken(token);
  if (!found || !isDayKey(day)) return null;
  const { payload, student, groupIds } = found;

  const groups = await loadGroups(payload, groupIds);
  if (!groupIds.length) {
    return { day, student: { fullName: student.fullName }, lessons: [], prevDay: null, nextDay: null };
  }

  const range = dayKeyQueryRange(day, day);
  const near = (op: "less_than" | "greater_than_equal", sort: string) =>
    payload.find({
      collection: "lessons",
      where: {
        group: { in: groupIds },
        hasPlan: { equals: true },
        date: { [op]: op === "less_than" ? range.less_than : range.greater_than_equal },
      },
      sort,
      depth: 0,
      limit: 10,
      select: { date: true },
    });

  const [lessons, before, after] = await Promise.all([
    payload.find({
      collection: "lessons",
      where: { group: { in: groupIds }, date: range },
      depth: 0,
      pagination: false,
      select: {
        date: true,
        group: true,
        hasPlan: true,
        volume: true,
        attendees: true,
        plan: true,
      },
    }),
    near("less_than", "-date"),
    near("greater_than_equal", "date"),
  ]);

  const dayLessons = lessons.docs
    .filter((l) => toDayKey(l.date) === day)
    .map((l) => ({ ...lessonInfo(l, student.id, groups), plan: l.plan ?? null }))
    .sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));

  return {
    day,
    student: { fullName: student.fullName },
    lessons: dayLessons,
    prevDay: before.docs.map((l) => toDayKey(l.date)).find((k) => k < day) ?? null,
    nextDay: after.docs.map((l) => toDayKey(l.date)).find((k) => k > day) ?? null,
  };
};

export type TrainingWeek = NonNullable<Awaited<ReturnType<typeof getTrainingWeek>>>;
export type TrainingDay = NonNullable<Awaited<ReturnType<typeof getTrainingDay>>>;
