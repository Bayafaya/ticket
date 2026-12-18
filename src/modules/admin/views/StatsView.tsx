import Link from "next/link";
import type { AdminViewServerProps, PayloadRequest } from "payload";
import React from "react";

import { AdminPage } from "./AdminPage";
import {
  addDaysToKey,
  formatDate,
  getSubscriptionStatus,
  isUsableStatus,
  relId,
  toDayKey,
  weekStartKey,
} from "../lib/crm";
import { loadClubSettings } from "../lib/gameData";


const MUTED = "var(--theme-elevation-500)";
const LINE = "1px solid var(--theme-elevation-150)";
const MONTHS = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];

const th: React.CSSProperties = { textAlign: "left", padding: "6px 12px 6px 0", color: MUTED, fontWeight: 600, whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "6px 12px 6px 0", borderTop: LINE, whiteSpace: "nowrap" };
const tdNum: React.CSSProperties = { ...td, textAlign: "right", fontVariantNumeric: "tabular-nums" };
const section: React.CSSProperties = { border: LINE, borderRadius: 8, padding: 16, marginBottom: 16, overflowX: "auto" };

const num = (v: unknown) => Number(relId(v as number));

const Bar = ({ value, max }: { value: number; max: number }) => (
  <div style={{ width: 200, height: 10, background: "var(--theme-elevation-100)", borderRadius: 5 }}>
    <div
      style={{
        width: `${max ? (value / max) * 100 : 0}%`,
        height: "100%",
        borderRadius: 5,
        background: "var(--theme-success-500, #2e7d32)",
      }}
    />
  </div>
);

type Visit = { day: string; groupId: number; studentId: number; late: boolean };

const Stats = async ({ req, year, groupId }: { req: PayloadRequest; year: string | null; groupId: number | null }) => {
  const { payload } = req;
  const common = { depth: 0, pagination: false, req } as const;
  const [attendances, subscriptions, groups, students, settings] = await Promise.all([
    payload.find({ collection: "attendances", ...common, select: { date: true, group: true, student: true, lateMinutes: true } }),
    payload.find({
      collection: "subscriptions",
      ...common,
      select: { startDate: true, endDate: true, graceDays: true, sessionsTotal: true, sessionsUsed: true },
    }),
    payload.find({ collection: "groups", ...common, sort: "name", select: { name: true } }),
    payload.count({ collection: "students", where: { isActive: { not_equals: false } }, req }),
    loadClubSettings(payload, req),
  ]);

  const today = toDayKey(new Date());
  const all: Visit[] = attendances.docs.map((a) => ({
    day: toDayKey(a.date),
    groupId: num(a.group),
    studentId: num(a.student),
    late: (a.lateMinutes ?? 0) > settings.lateGraceMinutes,
  }));
  const visits = groupId ? all.filter((v) => v.groupId === groupId) : all;
  const subs = subscriptions.docs.map((s) => ({ ...s, day: toDayKey(s.startDate) }));

  const years = [...new Set([today.slice(0, 4), ...all.map((v) => v.day.slice(0, 4))])].sort().reverse();
  const selYear = year && years.includes(year) ? year : today.slice(0, 4);
  const inYear = visits.filter((v) => v.day.startsWith(selYear));

  const monday = weekStartKey(today);
  const count = (pred: (v: Visit) => boolean) => visits.filter(pred).length;
  const cards = [
    { label: "Сегодня", value: count((v) => v.day === today) },
    { label: "Эта неделя", value: count((v) => v.day >= monday && v.day <= today) },
    { label: "Этот месяц", value: count((v) => v.day.slice(0, 7) === today.slice(0, 7)) },
    { label: `${today.slice(0, 4)} год`, value: count((v) => v.day.startsWith(today.slice(0, 4))) },
    { label: "Занимаются", value: students.totalDocs },
    {
      label: "Действующих абонементов",
      value: subscriptions.docs.filter((s) => isUsableStatus(getSubscriptionStatus(s, today))).length,
    },
  ];

  // По дням — последние 30
  const days = Array.from({ length: 30 }, (_, i) => addDaysToKey(today, -i));
  const perDay = new Map<string, number>();
  visits.forEach((v) => perDay.set(v.day, (perDay.get(v.day) ?? 0) + 1));
  const maxDay = Math.max(0, ...days.map((d) => perDay.get(d) ?? 0));

  // По месяцам выбранного года
  const shownGroups = groups.docs.filter((g) => !groupId || g.id === groupId);
  const months = MONTHS.map((label, i) => {
    const key = `${selYear}-${String(i + 1).padStart(2, "0")}`;
    const list = inYear.filter((v) => v.day.startsWith(key));
    return {
      key,
      label,
      byGroup: shownGroups.map((g) => list.filter((v) => v.groupId === g.id).length),
      total: list.length,
      students: new Set(list.map((v) => v.studentId)).size,
      late: list.filter((v) => v.late).length,
      subs: subs.filter((s) => s.day.startsWith(key)).length,
    };
  }).filter((m) => m.key <= today.slice(0, 7));
  // Пустые месяцы до начала учёта не показываем
  const firstMonth = months.findIndex((m) => m.total > 0 || m.subs > 0);
  const shownMonths = firstMonth === -1 ? [] : months.slice(firstMonth);

  // По годам
  const yearRows = years.map((y) => {
    const list = visits.filter((v) => v.day.startsWith(y));
    return {
      year: y,
      total: list.length,
      students: new Set(list.map((v) => v.studentId)).size,
      subs: subs.filter((s) => s.day.startsWith(y)).length,
    };
  });

  // По группам за год
  const groupRows = groups.docs.map((g) => {
    const list = all.filter((v) => v.groupId === g.id && v.day.startsWith(selYear));
    const trainings = new Set(list.map((v) => v.day)).size;
    return {
      name: g.name,
      total: list.length,
      trainings,
      avg: trainings ? (list.length / trainings).toFixed(1) : "—",
      students: new Set(list.map((v) => v.studentId)).size,
      late: list.filter((v) => v.late).length,
    };
  });

  const href = (params: { year?: string; group?: number | null }) => {
    const y = params.year ?? selYear;
    const g = params.group === undefined ? groupId : params.group;
    return `/admin/stats?year=${y}${g ? `&group=${g}` : ""}`;
  };
  const chip = (active: boolean): React.CSSProperties => ({
    padding: "4px 12px",
    borderRadius: 999,
    border: LINE,
    textDecoration: "none",
    color: "inherit",
    background: active ? "var(--theme-elevation-150)" : "transparent",
    fontWeight: active ? 700 : 400,
  });

  return (
    <div style={{ paddingBottom: 48 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {years.map((y) => (
          <Link key={y} href={href({ year: y })} style={chip(y === selYear)}>
            {y}
          </Link>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        <Link href={href({ group: null })} style={chip(!groupId)}>
          Все группы
        </Link>
        {groups.docs.map((g) => (
          <Link key={g.id} href={href({ group: g.id })} style={chip(g.id === groupId)}>
            {g.name}
          </Link>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
        {cards.map((c) => (
          <div key={c.label} style={{ border: LINE, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 28, fontWeight: 800 }}>{c.value}</div>
            <div style={{ color: MUTED, fontSize: 13 }}>{c.label}</div>
          </div>
        ))}
      </div>

      <div style={section}>
        <h3 style={{ marginTop: 0 }}>По месяцам, {selYear}</h3>
        <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>Месяц</th>
              {shownGroups.map((g) => (
                <th key={g.id} style={{ ...th, textAlign: "right" }}>{g.name}</th>
              ))}
              <th style={{ ...th, textAlign: "right" }}>Всего посещений</th>
              <th style={{ ...th, textAlign: "right" }}>Учеников</th>
              <th style={{ ...th, textAlign: "right" }}>Опозданий</th>
              <th style={{ ...th, textAlign: "right" }}>Новых абонементов</th>
            </tr>
          </thead>
          <tbody>
            {shownMonths.map((m) => (
              <tr key={m.key}>
                <td style={td}>{m.label}</td>
                {m.byGroup.map((n, i) => (
                  <td key={i} style={tdNum}>{n || "—"}</td>
                ))}
                <td style={{ ...tdNum, fontWeight: 700 }}>{m.total}</td>
                <td style={tdNum}>{m.students}</td>
                <td style={tdNum}>{m.late || "—"}</td>
                <td style={tdNum}>{m.subs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={section}>
        <h3 style={{ marginTop: 0 }}>По группам, {selYear}</h3>
        <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>Группа</th>
              <th style={{ ...th, textAlign: "right" }}>Посещений</th>
              <th style={{ ...th, textAlign: "right" }}>Тренировок</th>
              <th style={{ ...th, textAlign: "right" }}>В среднем на тренировке</th>
              <th style={{ ...th, textAlign: "right" }}>Учеников</th>
              <th style={{ ...th, textAlign: "right" }}>Опозданий</th>
            </tr>
          </thead>
          <tbody>
            {groupRows.map((g) => (
              <tr key={g.name}>
                <td style={td}>{g.name}</td>
                <td style={{ ...tdNum, fontWeight: 700 }}>{g.total}</td>
                <td style={tdNum}>{g.trainings}</td>
                <td style={tdNum}>{g.avg}</td>
                <td style={tdNum}>{g.students}</td>
                <td style={tdNum}>{g.late || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={section}>
        <h3 style={{ marginTop: 0 }}>По дням, последние 30</h3>
        <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <tbody>
            {days.map((d) => (
              <tr key={d}>
                <td style={{ ...td, color: MUTED }}>
                  {formatDate(`${d}T12:00:00Z`, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}
                </td>
                <td style={tdNum}>{perDay.get(d) ?? "—"}</td>
                <td style={td}>
                  <Bar value={perDay.get(d) ?? 0} max={maxDay} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={section}>
        <h3 style={{ marginTop: 0 }}>По годам</h3>
        <table style={{ borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>Год</th>
              <th style={{ ...th, textAlign: "right" }}>Посещений</th>
              <th style={{ ...th, textAlign: "right" }}>Учеников</th>
              <th style={{ ...th, textAlign: "right" }}>Абонементов</th>
            </tr>
          </thead>
          <tbody>
            {yearRows.map((y) => (
              <tr key={y.year}>
                <td style={td}>{y.year}</td>
                <td style={{ ...tdNum, fontWeight: 700 }}>{y.total}</td>
                <td style={tdNum}>{y.students}</td>
                <td style={tdNum}>{y.subs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const StatsView = (props: AdminViewServerProps) => {
  const sp = props.searchParams ?? {};
  const year = typeof sp.year === "string" ? sp.year : null;
  const groupId = typeof sp.group === "string" && /^\d+$/.test(sp.group) ? Number(sp.group) : null;
  return (
    <AdminPage
      {...props}
      title="Статистика"
      path="/admin/stats"
      description="Посещения по месяцам, группам, дням и годам. Фильтр по группе меняет все таблицы, кроме «По группам»."
    >
      {async (req) => <Stats req={req} year={year} groupId={groupId} />}
    </AdminPage>
  );
};
