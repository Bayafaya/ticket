"use client";

import React, { useState } from "react";

type Option = { id: number; name: string };

const MUTED = "var(--theme-elevation-500)";
const LINE = "1px solid var(--theme-elevation-150)";

const field: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  fontSize: 15,
  borderRadius: 6,
  border: LINE,
  background: "var(--theme-input-bg, var(--theme-elevation-0))",
  color: "var(--theme-text)",
};
const label: React.CSSProperties = { display: "block", fontWeight: 600, margin: "16px 0 6px" };

const ACTIONS = [
  { value: "extend", label: "Продлить срок абонемента", unit: "дней", hint: "Например, бассейн закрыт неделю — +7 дней всем." },
  { value: "bonus", label: "Начислить бонусные занятия (поощрение)", unit: "занятий", hint: "+1 занятие к абонементу в награду." },
  { value: "freeze", label: "Заморозить абонемент", unit: "дней", hint: "Болезнь, отпуск: срок сдвигается, пропуски в эти дни не считаются." },
] as const;

export const BulkClient = ({ groups, students }: { groups: Option[]; students: Option[] }) => {
  const [action, setAction] = useState<(typeof ACTIONS)[number]["value"]>("extend");
  const [target, setTarget] = useState<"all" | "group" | "students">("all");
  const [groupId, setGroupId] = useState<number | "">("");
  const [studentIds, setStudentIds] = useState<number[]>([]);
  const [amount, setAmount] = useState(7);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ updated: string[]; skipped: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const current = ACTIONS.find((a) => a.value === action)!;
  const who =
    target === "all"
      ? "всем занимающимся"
      : target === "group"
        ? `группе «${groups.find((g) => g.id === groupId)?.name ?? "…"}»`
        : `${studentIds.length} ученикам`;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`${current.label}: ${amount} ${current.unit} — ${who}?`)) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/bulk/subscriptions", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          target,
          groupId: groupId || null,
          studentIds,
          amount,
          date: action === "freeze" ? `${date}T12:00:00.000Z` : null,
          note,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Ошибка");
      setResult(json);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: number) =>
    setStudentIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <form onSubmit={submit} style={{ maxWidth: 640, paddingBottom: 48 }}>
      <label style={label}>Что сделать</label>
      {ACTIONS.map((a) => (
        <label key={a.value} style={{ display: "flex", gap: 8, padding: "6px 0", cursor: "pointer" }}>
          <input type="radio" checked={action === a.value} onChange={() => setAction(a.value)} />
          <span>
            {a.label}
            <br />
            <small style={{ color: MUTED }}>{a.hint}</small>
          </span>
        </label>
      ))}

      <div style={{ display: "flex", gap: 16 }}>
        <div style={{ flex: 1 }}>
          <label style={label}>Сколько {current.unit}</label>
          <input
            type="number"
            min={1}
            max={365}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            style={field}
          />
        </div>
        {action === "freeze" && (
          <div style={{ flex: 1 }}>
            <label style={label}>С даты</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} style={field} />
          </div>
        )}
      </div>

      <label style={label}>Кому</label>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {(
          [
            ["all", "Всем"],
            ["group", "Группе"],
            ["students", "Выбранным ученикам"],
          ] as const
        ).map(([value, text]) => (
          <label key={value} style={{ display: "flex", gap: 6, cursor: "pointer" }}>
            <input type="radio" checked={target === value} onChange={() => setTarget(value)} />
            {text}
          </label>
        ))}
      </div>

      {target === "group" && (
        <select
          required
          value={groupId}
          onChange={(e) => setGroupId(e.target.value ? Number(e.target.value) : "")}
          style={{ ...field, marginTop: 10 }}
        >
          <option value="">— выберите группу —</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      )}

      {target === "students" && (
        <div style={{ marginTop: 10, border: LINE, borderRadius: 6, padding: 10 }}>
          <input
            type="search"
            placeholder="Поиск…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{ ...field, marginBottom: 8 }}
          />
          <div style={{ maxHeight: 260, overflow: "auto" }}>
            {students
              .filter((s) => s.name.toLowerCase().includes(filter.trim().toLowerCase()))
              .map((s) => (
                <label key={s.id} style={{ display: "flex", gap: 8, padding: "4px 0", cursor: "pointer" }}>
                  <input type="checkbox" checked={studentIds.includes(s.id)} onChange={() => toggle(s.id)} />
                  {s.name}
                </label>
              ))}
          </div>
          <small style={{ color: MUTED }}>Выбрано: {studentIds.length}</small>
        </div>
      )}

      <label style={label}>Причина (видна в абонементе)</label>
      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Бассейн закрыт на ремонт"
        style={field}
      />

      <button
        type="submit"
        disabled={busy}
        style={{
          marginTop: 20,
          padding: "12px 20px",
          borderRadius: 6,
          border: "none",
          background: "var(--theme-elevation-800)",
          color: "var(--theme-elevation-0)",
          fontWeight: 700,
          fontSize: 15,
          cursor: "pointer",
        }}
      >
        {busy ? "Сохраняю…" : "Применить"}
      </button>

      {error && <p style={{ color: "var(--theme-error-500)", fontWeight: 600 }}>{error}</p>}
      {result && (
        <div style={{ marginTop: 20, border: LINE, borderRadius: 8, padding: 16 }}>
          <b>Готово: изменено абонементов — {result.updated.length}</b>
          {result.updated.length > 0 && <p style={{ color: MUTED }}>{result.updated.join(", ")}</p>}
          {result.skipped.length > 0 && (
            <p style={{ color: "var(--theme-warning-500, #b26a00)" }}>
              Без действующего абонемента (пропущены): {result.skipped.join(", ")}
            </p>
          )}
        </div>
      )}
    </form>
  );
};
