"use client";

import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";

export type ReceptionData = {
  todayLabel: string;
  presenceMinutes: number;
  graceMinutes: number;
  todayGroups: { id: number; name: string; times: string[] }[];
  students: {
    id: number;
    name: string;
    groupIds: number[];
    /** grace — срок вышел, идёт заморозка (until — последний день заморозки). */
    sub: { left: number; until: string; grace: boolean } | null;
  }[];
  attendances: {
    id: number;
    studentId: number;
    studentName: string;
    groupName: string;
    arrivedAt: string | null;
    arrivedLabel: string | null;
    lateMinutes: number | null;
  }[];
};

const MUTED = "var(--theme-elevation-500)";
const LINE = "1px solid var(--theme-elevation-150)";
const GOOD = "var(--theme-success-500, #2e7d32)";
const BAD = "var(--theme-error-500, #c62828)";
const WARN = "var(--theme-warning-500, #b26a00)";

const card: React.CSSProperties = {
  border: LINE,
  borderRadius: 8,
  padding: 16,
  marginBottom: 16,
  background: "var(--theme-elevation-0)",
};

const btn = (primary: boolean): React.CSSProperties => ({
  padding: "8px 16px",
  borderRadius: 6,
  border: primary ? "none" : LINE,
  background: primary ? "var(--theme-success-500, #2e7d32)" : "transparent",
  color: primary ? "#fff" : "var(--theme-text)",
  fontWeight: 600,
  fontSize: 14,
  cursor: "pointer",
  whiteSpace: "nowrap",
});

const post = async (url: string, body: unknown) => {
  const res = await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Ошибка сохранения");
  return json;
};

export const ReceptionClient = ({ data }: { data: ReceptionData }) => {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Раз в минуту: обновляем часы и данные (кто «сейчас на тренировке»)
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      router.refresh();
    }, 60000);
    return () => clearInterval(t);
  }, [router]);

  const byStudent = useMemo(() => {
    const map = new Map<number, ReceptionData["attendances"]>();
    data.attendances.forEach((a) => map.set(a.studentId, [...(map.get(a.studentId) ?? []), a]));
    return map;
  }, [data.attendances]);

  const present = data.attendances.filter(
    (a) => a.arrivedAt && now - Date.parse(a.arrivedAt) < data.presenceMinutes * 60000,
  );

  const q = query.trim().toLowerCase();
  const match = (s: { name: string }) => !q || s.name.toLowerCase().includes(q);
  const inTodayGroups = new Set(data.todayGroups.map((g) => g.id));

  const run = async (
    key: number,
    fn: () => Promise<{ student?: string; group?: string; already?: boolean }>,
    ok: string,
  ) => {
    setBusy(key);
    setMessage(null);
    try {
      const res = await fn();
      const what = res.already ? "уже был(а) отмечен(а)" : ok;
      setMessage({ text: res.student ? `${res.student} — ${what}${res.group ? ` (${res.group})` : ""}` : ok, ok: true });
      setQuery("");
      router.refresh();
    } catch (e) {
      setMessage({ text: (e as Error).message, ok: false });
    } finally {
      setBusy(null);
    }
  };

  const checkIn = (studentId: number, groupId?: number) =>
    run(studentId, () => post("/api/reception/check-in", { studentId, groupId }), "отмечен(а)");
  const undo = (attendanceId: number) =>
    run(-attendanceId, () => post("/api/reception/undo", { attendanceId }), "Отметка отменена");

  const renderRow = (s: ReceptionData["students"][number], groupId?: number) => {
    const visits = byStudent.get(s.id) ?? [];
    return (
      <div
        key={s.id}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "10px 0",
          borderTop: LINE,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: "1 1 220px" }}>
          <div style={{ fontWeight: 600, fontSize: 15 }}>{s.name}</div>
          <div style={{ fontSize: 13, color: !s.sub ? BAD : s.sub.grace ? WARN : MUTED }}>
            {!s.sub
              ? "Нет действующего абонемента"
              : s.sub.grace
                ? `⏳ Заморозка: осталось ${s.sub.left} · доходить до ${s.sub.until}`
                : `Осталось ${s.sub.left} · до ${s.sub.until}`}
          </div>
        </div>
        {visits.map((v) => (
          <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ color: GOOD, fontWeight: 700 }}>✓ {v.arrivedLabel ?? "отмечен"}</span>
            {v.lateMinutes !== null && v.lateMinutes > data.graceMinutes && (
              <span style={{ color: WARN, fontWeight: 600, fontSize: 13 }}>
                опоздал(а) на {v.lateMinutes} мин
              </span>
            )}
            <button
              type="button"
              style={{ ...btn(false), padding: "4px 10px", fontSize: 13 }}
              disabled={busy !== null}
              onClick={() => undo(v.id)}
            >
              Отменить
            </button>
          </div>
        ))}
        {!visits.length && (
          <button
            type="button"
            style={{ ...btn(true), opacity: s.sub ? 1 : 0.4 }}
            disabled={busy !== null || !s.sub}
            title={s.sub ? undefined : "Сначала оформите абонемент"}
            onClick={() => checkIn(s.id, groupId)}
          >
            {busy === s.id ? "…" : "Пришёл"}
          </button>
        )}
      </div>
    );
  };

  const others = data.students.filter(
    (s) => !s.groupIds.some((g) => inTodayGroups.has(g)) && match(s),
  );

  return (
    <div style={{ maxWidth: 900, paddingBottom: 48 }}>
      <div style={{ ...card, display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, color: MUTED, textTransform: "capitalize" }}>{data.todayLabel}</div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.1 }}>{present.length}</div>
          <div style={{ color: MUTED }}>сейчас на тренировке</div>
        </div>
        <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 6 }}>
          {present.map((a) => (
            <span
              key={a.id}
              style={{
                padding: "4px 10px",
                borderRadius: 999,
                background: "var(--theme-elevation-100)",
                fontSize: 13,
              }}
            >
              {a.studentName} · {a.arrivedLabel}
            </span>
          ))}
          {!present.length && <span style={{ color: MUTED }}>Никого — отметки сбрасываются через {data.presenceMinutes} мин</span>}
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{data.attendances.length}</div>
          <div style={{ color: MUTED, fontSize: 13 }}>всего за сегодня</div>
        </div>
      </div>

      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Поиск ученика по имени…"
        style={{
          width: "100%",
          padding: "12px 14px",
          fontSize: 16,
          borderRadius: 8,
          border: LINE,
          background: "var(--theme-input-bg, var(--theme-elevation-0))",
          color: "var(--theme-text)",
          marginBottom: 12,
        }}
      />

      {message && (
        <div
          style={{
            ...card,
            padding: "10px 14px",
            borderColor: message.ok ? GOOD : BAD,
            color: message.ok ? GOOD : BAD,
            fontWeight: 600,
          }}
        >
          {message.text}
        </div>
      )}

      {data.todayGroups.length === 0 && (
        <div style={{ ...card, color: MUTED }}>Сегодня по расписанию занятий нет — найдите ученика поиском.</div>
      )}

      {data.todayGroups.map((g) => {
        const list = data.students.filter((s) => s.groupIds.includes(g.id) && match(s));
        if (!list.length && q) return null;
        const came = list.filter((s) => byStudent.has(s.id)).length;
        return (
          <div key={g.id} style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
              <b style={{ fontSize: 16 }}>
                {g.times.join(", ")} · {g.name}
              </b>
              <span style={{ color: MUTED }}>
                пришли {came} из {list.length}
              </span>
            </div>
            {list.map((s) => renderRow(s, g.id))}
            {!list.length && <div style={{ color: MUTED, paddingTop: 8 }}>В группе нет учеников</div>}
          </div>
        );
      })}

      {q && others.length > 0 && (
        <div style={card}>
          <b style={{ fontSize: 16 }}>Другие ученики</b>
          {others.map((s) => renderRow(s))}
        </div>
      )}
    </div>
  );
};
