import type { AdminViewServerProps, PayloadRequest } from "payload";
import React from "react";

import { AdminPage } from "./AdminPage";
import { ReceptionClient, type ReceptionData } from "./ReceptionClient";
import {
  dayKeyQueryRange,
  formatClock,
  formatDate,
  getSubscriptionStatus,
  isUsableStatus,
  lastUsableDay,
  relId,
  toDayKey,
  weekdayOfKey,
} from "../lib/crm";
import { loadClubSettings } from "../lib/gameData";


const num = (v: unknown) => Number(relId(v as number));

const loadReceptionData = async (req: PayloadRequest): Promise<ReceptionData> => {
  const { payload } = req;
  const now = new Date();
  const today = toDayKey(now);
  const weekday = weekdayOfKey(today);
  const common = { depth: 0, pagination: false, req } as const;

  const [settings, groups, students, subscriptions, attendances] = await Promise.all([
    loadClubSettings(payload, req),
    payload.find({
      collection: "groups",
      where: { isActive: { not_equals: false } },
      sort: "name",
      ...common,
      select: { name: true, schedule: true },
    }),
    payload.find({
      collection: "students",
      where: { isActive: { not_equals: false } },
      sort: "fullName",
      ...common,
      select: { fullName: true, groups: true },
      context: { skipSubscriptionInfo: true },
    }),
    payload.find({
      collection: "subscriptions",
      // С запасом на заморозку после окончания (её длина задаётся в типе абонемента)
      where: { endDate: { greater_than_equal: new Date(now.getTime() - 120 * 86400000).toISOString() } },
      sort: "endDate",
      ...common,
      select: {
        student: true,
        startDate: true,
        endDate: true,
        graceDays: true,
        sessionsTotal: true,
        sessionsUsed: true,
      },
    }),
    payload.find({
      collection: "attendances",
      where: { date: dayKeyQueryRange(today, today) },
      sort: "-arrivedAt",
      ...common,
      select: { student: true, group: true, date: true, arrivedAt: true, lateMinutes: true },
    }),
  ]);

  // Абонемент, с которого спишется занятие: действующий или в заморозке, кончается раньше
  const activeSub = new Map<number, { left: number; until: string; grace: boolean }>();
  for (const s of subscriptions.docs) {
    const id = num(s.student);
    const status = getSubscriptionStatus(s, today);
    if (activeSub.has(id) || !isUsableStatus(status)) continue;
    const grace = status === "grace";
    activeSub.set(id, {
      left: (s.sessionsTotal ?? 0) - (s.sessionsUsed ?? 0),
      until: formatDate(grace ? `${lastUsableDay(s)}T12:00:00Z` : (s.endDate as string), {
        day: "numeric",
        month: "short",
        ...(grace ? { timeZone: "UTC" } : {}),
      }),
      grace,
    });
  }

  const studentNames = new Map(students.docs.map((s) => [s.id, s.fullName]));
  const groupNames = new Map(groups.docs.map((g) => [g.id, g.name]));

  return {
    todayLabel: formatDate(now, { weekday: "long", day: "numeric", month: "long" }),
    presenceMinutes: settings.presenceMinutes,
    graceMinutes: settings.lateGraceMinutes,
    todayGroups: groups.docs
      .map((g) => ({
        id: g.id,
        name: g.name,
        times: (g.schedule ?? []).filter((s) => s.weekday === weekday).map((s) => s.time).sort(),
      }))
      .filter((g) => g.times.length)
      .sort((a, b) => a.times[0].localeCompare(b.times[0])),
    students: students.docs.map((s) => ({
      id: s.id,
      name: s.fullName,
      groupIds: (s.groups ?? []).map(num),
      sub: activeSub.get(s.id) ?? null,
    })),
    attendances: attendances.docs
      .filter((a) => toDayKey(a.date) === today)
      .map((a) => ({
        id: a.id,
        studentId: num(a.student),
        studentName: studentNames.get(num(a.student)) ?? "Ученик не занимается",
        groupName: groupNames.get(num(a.group)) ?? "",
        arrivedAt: a.arrivedAt ?? null,
        arrivedLabel: a.arrivedAt ? formatClock(a.arrivedAt) : null,
        lateMinutes: a.lateMinutes ?? null,
      })),
  };
};

export const ReceptionView = (props: AdminViewServerProps) => (
  <AdminPage
    {...props}
    title="Ресепшен"
    path="/admin/reception"
    description="Отмечайте учеников при входе: время прихода записывается, опоздания считаются по расписанию группы, занятие списывается с абонемента."
  >
    {async (req) => <ReceptionClient data={await loadReceptionData(req)} />}
  </AdminPage>
);
