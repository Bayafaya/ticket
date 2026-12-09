import "server-only";

import { getPayload } from "payload";
import { cache } from "react";

import { isValidAccessToken } from "@/modules/admin/lib/accessToken";
import {
  daysBetween,
  formatClock,
  getSubscriptionStatus,
  relId,
  toDayKey,
  WEEKDAY_OPTIONS,
} from "@/modules/admin/lib/crm";
import { loadClubSettings } from "@/modules/admin/lib/gameData";
import { buildResultSeries } from "@/modules/admin/lib/progress";
import config from "@payload-config";

const RECENT_VISITS = 30;

/** Ученик по токену личной ссылки (минимум полей). null — если токен неверный. */
export const getStudentByToken = cache(async (token: string) => {
  if (!isValidAccessToken(token)) return null;

  const payload = await getPayload({ config });
  const { docs } = await payload.find({
    collection: "students",
    where: { accessToken: { equals: token } },
    depth: 0,
    limit: 1,
    context: { skipSubscriptionInfo: true },
  });
  const student = docs[0];
  if (!student) return null;

  return {
    payload,
    student,
    groupIds: (student.groups ?? [])
      .map((g) => relId(g))
      .filter((id): id is number => typeof id === "number"),
  };
});

/**
 * Данные кабинета ученика по токену личной ссылки.
 * Возвращает только то, что можно показывать ученику (без заметок тренера и служебных полей).
 * null — если токен неверный.
 */
export const getCabinet = cache(async (token: string) => {
  const found = await getStudentByToken(token);
  if (!found) return null;
  const { payload, student, groupIds } = found;

  const today = toDayKey(new Date());
  const monthStart = `${today.slice(0, 7)}-01`;

  const [groups, subscriptions, results, visits, settings] = await Promise.all([
    groupIds.length
      ? payload.find({
        collection: "groups",
        where: { id: { in: groupIds } },
        depth: 0,
        pagination: false,
        select: { name: true, schedule: true, isActive: true },
      })
      : null,
    payload.find({
      collection: "subscriptions",
      where: { student: { equals: student.id } },
      sort: "-startDate",
      depth: 0,
      pagination: false,
    }),
    payload.find({
      collection: "results",
      where: { student: { equals: student.id } },
      sort: ["date", "id"],
      depth: 1,
      pagination: false,
      // Только дисциплина: populate ученика лишний (и запускает «Текущий абонемент»)
      select: { date: true, value: true, kind: true, pool: true, distance: true },
    }),
    payload.find({
      collection: "attendances",
      where: { student: { equals: student.id } },
      sort: "-date",
      depth: 1,
      limit: RECENT_VISITS,
      select: { date: true, group: true, arrivedAt: true, lateMinutes: true },
    }),
    loadClubSettings(payload),
  ]);

  const weekdayOrder = (v: string) => WEEKDAY_OPTIONS.findIndex((w) => w.value === v);

  const subs = subscriptions.docs.map((s) => {
    const status = getSubscriptionStatus(s, today);
    const left = Math.max((s.sessionsTotal ?? 0) - (s.sessionsUsed ?? 0), 0);
    return {
      id: s.id,
      startDate: s.startDate,
      endDate: s.endDate as string,
      total: s.sessionsTotal ?? 0,
      used: s.sessionsUsed ?? 0,
      left,
      status,
      daysLeft: s.endDate ? daysBetween(today, toDayKey(s.endDate)) : null,
      adjustments: (s.adjustments ?? []).map((a) => ({
        id: a.id ?? `${a.kind}-${a.date}`,
        kind: a.kind,
        date: a.date,
        days: a.days ?? null,
        sessions: a.sessions ?? null,
        note: a.note ?? null,
      })),
    };
  });

  // Действующий: активный, который заканчивается раньше (с него и спишется следующее занятие)
  const active =
    [...subs]
      .filter((s) => s.status === "active")
      .sort((a, b) => a.endDate.localeCompare(b.endDate))[0] ?? null;
  const upcoming = subs.filter((s) => s.status === "upcoming");

  return {
    student: { id: student.id, fullName: student.fullName },
    groups: (groups?.docs ?? [])
      .filter((g) => g.isActive !== false)
      .map((g) => ({
        id: g.id,
        name: g.name,
        schedule: [...(g.schedule ?? [])]
          .sort(
            (a, b) =>
              weekdayOrder(a.weekday) - weekdayOrder(b.weekday) || a.time.localeCompare(b.time),
          )
          .map((s) => ({
            day: WEEKDAY_OPTIONS.find((w) => w.value === s.weekday)?.short ?? s.weekday,
            time: s.time,
          })),
      })),
    subscription: {
      active,
      upcoming,
      history: subs.filter((s) => s.id !== active?.id && s.status !== "upcoming"),
    },
    series: buildResultSeries(results.docs),
    visits: {
      total: visits.totalDocs,
      thisMonth: visits.docs.filter((v) => toDayKey(v.date) >= monthStart).length,
      recent: visits.docs.map((v) => ({
        id: v.id,
        date: v.date,
        group: typeof v.group === "object" && v.group ? v.group.name : null,
        arrived: v.arrivedAt ? formatClock(v.arrivedAt) : null,
        late: (v.lateMinutes ?? 0) > settings.lateGraceMinutes ? v.lateMinutes : null,
      })),
    },
  };
});

export type Cabinet = NonNullable<Awaited<ReturnType<typeof getCabinet>>>;
