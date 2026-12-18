import { APIError, type PayloadRequest, type Where } from "payload";

import {
  dayKeyQueryRange,
  getSubscriptionStatus,
  isUsableStatus,
  minutesOfDay,
  parseClock,
  relId,
  toDayKey,
  weekdayOfKey,
} from "./crm";
import { lexicalHasContent } from "./richText";

const fail = (message: string) => new APIError(message, 400, null, true);

const ids = (values: unknown[] | null | undefined) =>
  (values ?? [])
    .map((v) => relId(v as number))
    .filter((v): v is number | string => v !== null)
    .map(Number);

type GroupDoc = { id: number; name: string; isActive?: boolean | null; schedule?: { weekday: string; time: string }[] | null };

/**
 * В какую группу отмечать: явно выбранную или ту, у которой сегодня занятие ближе всего к текущему времени.
 */
const pickGroup = (groups: GroupDoc[], groupId: number | null, now: Date) => {
  if (groupId !== null) {
    const chosen = groups.find((g) => g.id === groupId);
    if (chosen) return chosen;
  }
  const weekday = weekdayOfKey(toDayKey(now));
  const minutes = minutesOfDay(now);
  let best: { group: GroupDoc; distance: number } | null = null;
  for (const g of groups) {
    for (const s of g.schedule ?? []) {
      if (s.weekday !== weekday) continue;
      const distance = Math.abs(parseClock(s.time) - minutes);
      if (!best || distance < best.distance) best = { group: g, distance };
    }
  }
  return best?.group ?? groups[0];
};

/**
 * Отметка прихода на ресепшене: находит (или создаёт) сегодняшнее занятие группы и
 * добавляет ученика в «Пришли». Время прихода и опоздание записываются в посещение.
 */
export const checkInStudent = async (
  req: PayloadRequest,
  studentId: number,
  groupId: number | null = null,
) => {
  const now = new Date();
  const nowIso = now.toISOString();
  const today = toDayKey(now);

  const student = await req.payload.findByID({
    collection: "students",
    id: studentId,
    depth: 0,
    req,
    context: { skipSubscriptionInfo: true },
  });
  const groupIds = ids(student.groups);
  if (!groupIds.length) throw fail(`${student.fullName}: ученик не записан ни в одну группу`);

  const { docs: groups } = await req.payload.find({
    collection: "groups",
    where: { id: { in: groupIds }, isActive: { not_equals: false } },
    depth: 0,
    pagination: false,
    req,
  });
  if (!groups.length) throw fail(`${student.fullName}: группы ученика неактивны`);
  const group = pickGroup(groups, groupId, now);

  const { docs: lessons } = await req.payload.find({
    collection: "lessons",
    where: { group: { equals: group.id }, date: dayKeyQueryRange(today, today) },
    depth: 0,
    pagination: false,
    req,
  });
  const lesson = lessons.find((l) => toDayKey(l.date) === today);
  const context = { arrivals: { [String(studentId)]: nowIso } };
  const already = lesson ? ids(lesson.attendees).includes(studentId) : false;

  if (!lesson) {
    await req.payload.create({
      collection: "lessons",
      data: { group: group.id, date: nowIso, attendees: [studentId] },
      depth: 0,
      req,
      context,
    });
  } else {
    const attendees = ids(lesson.attendees);
    if (!attendees.includes(studentId)) attendees.push(studentId);
    await req.payload.update({
      collection: "lessons",
      id: lesson.id,
      data: { attendees },
      depth: 0,
      req,
      context,
    });
  }

  return { student: student.fullName, group: group.name, already };
};

/** Отмена отметки (ошиблись учеником): снимаем его с занятия — занятие вернётся на абонемент. */
export const cancelCheckIn = async (req: PayloadRequest, attendanceId: number) => {
  const attendance = await req.payload.findByID({
    collection: "attendances",
    id: attendanceId,
    depth: 0,
    req,
  });
  const lessonId = relId(attendance.lesson);
  const studentId = Number(relId(attendance.student));
  if (lessonId === null) throw fail("Посещение не привязано к занятию");

  const lesson = await req.payload.findByID({ collection: "lessons", id: lessonId, depth: 0, req });
  const attendees = ids(lesson.attendees).filter((id) => id !== studentId);

  // Пустое занятие, созданное ресепшеном по ошибке, удаляем целиком
  if (!attendees.length && !lexicalHasContent(lesson.plan) && !lesson.notes && !lesson.volume) {
    await req.payload.delete({ collection: "lessons", id: lessonId, req });
  } else {
    await req.payload.update({
      collection: "lessons",
      id: lessonId,
      data: { attendees },
      depth: 0,
      req,
    });
  }
};

export type BulkAction = "extend" | "bonus" | "freeze";

export type BulkRequest = {
  action: BulkAction;
  target: "all" | "group" | "students";
  groupId?: number | null;
  studentIds?: number[];
  amount: number;
  date?: string | null;
  note?: string | null;
};

/**
 * Массовое изменение текущих абонементов: продлить срок, начислить бонусные занятия, заморозить.
 * Применяется к действующему абонементу каждого ученика (если их несколько — к тому, что кончается раньше),
 * в том числе к абонементу в заморозке после окончания срока.
 */
export const bulkAdjustSubscriptions = async (req: PayloadRequest, body: BulkRequest) => {
  const amount = Math.floor(Number(body.amount));
  if (!["extend", "bonus", "freeze"].includes(body.action)) throw fail("Неизвестное действие");
  if (!Number.isFinite(amount) || amount < 1 || amount > 365) {
    throw fail("Количество — от 1 до 365");
  }

  const where: Where =
    body.target === "group"
      ? { groups: { in: [Number(body.groupId)] } }
      : body.target === "students"
        ? { id: { in: (body.studentIds ?? []).map(Number) } }
        : {};
  if (body.target === "group" && !body.groupId) throw fail("Выберите группу");
  if (body.target === "students" && !body.studentIds?.length) throw fail("Выберите учеников");

  const { docs: students } = await req.payload.find({
    collection: "students",
    where: { and: [where, { isActive: { not_equals: false } }] },
    depth: 0,
    pagination: false,
    sort: "fullName",
    req,
    context: { skipSubscriptionInfo: true },
  });

  const today = toDayKey(new Date());
  const date = body.action === "freeze" && body.date ? body.date : new Date().toISOString();
  const updated: string[] = [];
  const skipped: string[] = [];

  for (const student of students) {
    const { docs: subs } = await req.payload.find({
      collection: "subscriptions",
      where: { student: { equals: student.id } },
      sort: "endDate",
      depth: 0,
      pagination: false,
      req,
    });
    const active = subs.find((s) => isUsableStatus(getSubscriptionStatus(s, today)));
    if (!active) {
      skipped.push(student.fullName);
      continue;
    }
    await req.payload.update({
      collection: "subscriptions",
      id: active.id,
      data: {
        adjustments: [
          ...(active.adjustments ?? []),
          {
            kind: body.action,
            date,
            ...(body.action === "bonus" ? { sessions: amount } : { days: amount }),
            note: body.note?.trim() || null,
          },
        ],
      },
      depth: 0,
      req,
    });
    updated.push(student.fullName);
  }

  return { updated, skipped };
};
