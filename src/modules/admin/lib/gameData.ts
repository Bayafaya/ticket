import type { Payload, PayloadRequest } from "payload";

import { freezePeriods, lastUsableDay, relId, toDayKey } from "./crm";
import { buildGame, type GameInput } from "./game";
import { toMeasure } from "./swim";
import { DEFAULT_CLUB_SETTINGS } from "../globals/ClubSettings";

type Rel = number | string | { id: number | string } | null | undefined;
const num = (v: Rel) => {
  const id = relId(v);
  return id === null ? null : Number(id);
};

/** Имя для других учеников в рейтинге: «Имя в рейтинге» или первые два слова ФИО. */
export const ratingDisplayName = (s: { fullName: string; ratingName?: string | null }) =>
  s.ratingName?.trim() || s.fullName.trim().split(/\s+/).slice(0, 2).join(" ");

export const loadClubSettings = async (payload: Payload, req?: PayloadRequest) => {
  const s = await payload.findGlobal({ slug: "club-settings", depth: 0, req }).catch(() => null);
  return {
    lateGraceMinutes: s?.lateGraceMinutes ?? DEFAULT_CLUB_SETTINGS.lateGraceMinutes,
    presenceMinutes: s?.presenceMinutes ?? DEFAULT_CLUB_SETTINGS.presenceMinutes,
    studentResultsAutoApprove:
      s?.studentResultsAutoApprove ?? DEFAULT_CLUB_SETTINGS.studentResultsAutoApprove,
  };
};

/**
 * Загружает всё, что нужно для званий, наград и рейтингов, по всему клубу.
 * Объёмы небольшие (одна секция), поэтому считаем на лету на каждый запрос.
 */
export const loadGameInput = async (payload: Payload, req?: PayloadRequest): Promise<GameInput> => {
  const common = { depth: 0, pagination: false, req, overrideAccess: true } as const;
  const [students, groups, distances, results, lessons, attendances, subscriptions, settings] =
    await Promise.all([
      payload.find({
        collection: "students",
        ...common,
        select: { fullName: true, ratingName: true, groups: true, isActive: true },
        context: { skipSubscriptionInfo: true },
      }),
      payload.find({ collection: "groups", ...common, select: { schedule: true, isActive: true } }),
      payload.find({
        collection: "distances",
        ...common,
        select: { name: true, stroke: true, length: true, title: true, measure: true, isActive: true },
      }),
      payload.find({
        collection: "results",
        ...common,
        // В рейтинг и награды — только проверенные тренером результаты
        where: { approved: { not_equals: false } },
        select: { student: true, distance: true, pool: true, value: true, valueText: true, date: true },
      }),
      payload.find({ collection: "lessons", ...common, select: { group: true, date: true, attendees: true } }),
      payload.find({
        collection: "attendances",
        ...common,
        select: {
          student: true,
          lesson: true,
          subscription: true,
          date: true,
          arrivedAt: true,
          lateMinutes: true,
        },
      }),
      payload.find({
        collection: "subscriptions",
        ...common,
        select: {
          student: true,
          startDate: true,
          endDate: true,
          graceDays: true,
          sessionsTotal: true,
          sessionsUsed: true,
          sessionsUsedBefore: true,
          adjustments: true,
          createdAt: true,
        },
      }),
      loadClubSettings(payload, req),
    ]);

  const slotsByGroup = new Map(
    groups.docs
      .filter((g) => g.isActive !== false)
      .map((g) => [g.id, (g.schedule ?? []).map((s) => s.weekday)]),
  );

  return {
    today: toDayKey(new Date()),
    lateGraceMinutes: settings.lateGraceMinutes,
    students: students.docs.map((s) => {
      const groupIds = (s.groups ?? []).map(num).filter((id): id is number => id !== null);
      return {
        id: s.id,
        name: ratingDisplayName(s),
        isActive: s.isActive !== false,
        groupIds,
        slots: groupIds.flatMap((g) => slotsByGroup.get(g) ?? []),
      };
    }),
    disciplines: distances.docs.map((d) => ({
      id: d.id,
      name: d.name ?? "",
      stroke: d.stroke,
      length: d.length ?? null,
      title: d.title ?? null,
      measure: toMeasure(d.measure),
      isActive: d.isActive !== false,
    })),
    results: results.docs
      .filter((r) => r.value && num(r.student) !== null && num(r.distance) !== null)
      .map((r) => ({
        id: r.id,
        studentId: num(r.student)!,
        disciplineId: num(r.distance)!,
        pool: r.pool ?? null,
        value: r.value as number,
        text: r.valueText,
        day: toDayKey(r.date),
      })),
    // Проведённым считается занятие, на котором кто-то был
    lessons: lessons.docs
      .filter((l) => (l.attendees ?? []).length > 0 && num(l.group) !== null)
      .map((l) => ({ id: l.id, groupId: num(l.group)!, day: toDayKey(l.date) })),
    attendances: attendances.docs
      .filter((a) => num(a.student) !== null)
      .map((a) => ({
        studentId: num(a.student)!,
        lessonId: num(a.lesson),
        subscriptionId: num(a.subscription),
        day: toDayKey(a.date),
        arrivedAt: a.arrivedAt ?? null,
        lateMinutes: a.lateMinutes ?? null,
      })),
    subscriptions: subscriptions.docs
      .filter((s) => num(s.student) !== null && s.endDate)
      .map((s) => {
        const start = toDayKey(s.startDate);
        const entered = toDayKey(s.createdAt);
        return {
          id: s.id,
          studentId: num(s.student)!,
          start: (s.sessionsUsedBefore ?? 0) > 0 && entered > start ? entered : start,
          bought: start,
          end: lastUsableDay(s) as string,
          total: s.sessionsTotal ?? 0,
          used: s.sessionsUsed ?? 0,
          freezes: freezePeriods(s.adjustments),
        };
      }),
  };
};

export const loadGame = async (payload: Payload, req?: PayloadRequest) =>
  buildGame(await loadGameInput(payload, req));
