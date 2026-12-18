import "server-only";

import { getPayload } from "payload";
import { cache } from "react";

import { isValidAccessToken } from "@/modules/admin/lib/accessToken";
import {
  daysBetween,
  formatClock,
  getSubscriptionStatus,
  graceDaysOf,
  isUsableStatus,
  lastUsableDay,
  relId,
  toDayKey,
  WEEKDAY_OPTIONS,
} from "@/modules/admin/lib/crm";
import { loadClubSettings } from "@/modules/admin/lib/gameData";
import { buildResultSeries } from "@/modules/admin/lib/progress";
import {
  isDryland,
  isTimeMeasure,
  MEASURE_HINT,
  STROKE_OPTIONS,
  toMeasure,
} from "@/modules/admin/lib/swim";
import { isWaGender } from "@/modules/admin/lib/waPoints";
import { loadWaTables } from "@/modules/admin/lib/waPointsData";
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

  const [groups, subscriptions, results, pendingResults, distances, visits, settings, waTables] =
    await Promise.all([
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
        // Непроверенные (введённые учеником) — отдельным списком «На проверке»
        where: { student: { equals: student.id }, approved: { not_equals: false } },
        sort: ["date", "id"],
        depth: 1,
        pagination: false,
        // Только дисциплина: populate ученика лишний (и запускает «Текущий абонемент»)
        select: { date: true, value: true, kind: true, pool: true, distance: true, waPoints: true },
      }),
      payload.find({
        collection: "results",
        where: { student: { equals: student.id }, approved: { equals: false } },
        sort: "-createdAt",
        depth: 1,
        pagination: false,
        select: {
          date: true,
          valueText: true,
          kind: true,
          pool: true,
          distance: true,
          waPoints: true,
        },
      }),
      payload.find({
        collection: "distances",
        where: { isActive: { not_equals: false } },
        sort: "length",
        depth: 0,
        pagination: false,
        select: { name: true, stroke: true, measure: true, length: true, title: true },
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
      loadWaTables(payload),
    ]);

  const weekdayOrder = (v: string) => WEEKDAY_OPTIONS.findIndex((w) => w.value === v);

  const subs = subscriptions.docs.map((s) => {
    const status = getSubscriptionStatus(s, today);
    const left = Math.max((s.sessionsTotal ?? 0) - (s.sessionsUsed ?? 0), 0);
    const lastDay = lastUsableDay(s);
    return {
      id: s.id,
      startDate: s.startDate,
      endDate: s.endDate as string,
      total: s.sessionsTotal ?? 0,
      used: s.sessionsUsed ?? 0,
      left,
      status,
      /** Дней заморозки после окончания срока. */
      graceDays: graceDaysOf(s),
      /** Последний день заморозки ("YYYY-MM-DD"). */
      graceUntil: lastDay,
      // В заморозке — сколько дней осталось до её конца, иначе — до окончания срока
      daysLeft: s.endDate
        ? daysBetween(today, status === "grace" ? (lastDay as string) : toDayKey(s.endDate))
        : null,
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

  // Действующий: активный или в заморозке, который заканчивается раньше (с него спишется занятие)
  const active =
    [...subs]
      .filter((s) => isUsableStatus(s.status))
      .sort((a, b) => a.endDate.localeCompare(b.endDate))[0] ?? null;
  // Следующие: выданные заранее и вторые действующие (купил новый, пока старый в заморозке)
  const upcoming = subs
    .filter((s) => s.id !== active?.id && (s.status === "upcoming" || isUsableStatus(s.status)))
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const strokeOrder = (v: string) => STROKE_OPTIONS.findIndex((o) => o.value === v);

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
      history: subs.filter(
        (s) => s.id !== active?.id && s.status !== "upcoming" && !isUsableStatus(s.status),
      ),
    },
    series: buildResultSeries(results.docs),
    resultForm: {
      today,
      autoApprove: settings.studentResultsAutoApprove,
      disciplines: [...distances.docs]
        .sort((a, b) => strokeOrder(a.stroke) - strokeOrder(b.stroke))
        .map((d) => {
          const measure = toMeasure(d.measure);
          return {
            id: d.id,
            name: d.name ?? "",
            section: STROKE_OPTIONS.find((o) => o.value === d.stroke)?.label ?? d.stroke,
            hint: MEASURE_HINT[measure],
            isTime: isTimeMeasure(measure),
            dryland: isDryland(d.stroke),
            // Для подсказки «≈ N очков» при вводе (очки — только у официальных дистанций)
            stroke: d.stroke,
            length: d.length ?? null,
            title: d.title ?? null,
          };
        }),
      pending: pendingResults.docs.map((r) => ({
        id: r.id,
        name: typeof r.distance === "object" && r.distance ? (r.distance.name ?? "") : "",
        text: r.valueText,
        pool: r.pool ?? null,
        date: r.date,
        kind: r.kind,
        waPoints: r.waPoints ?? null,
      })),
      wa: { gender: isWaGender(student.gender) ? student.gender : null, tables: waTables },
    },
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
