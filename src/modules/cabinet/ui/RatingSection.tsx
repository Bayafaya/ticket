"use client";

import React, { useMemo, useState } from "react";

import type { RatingData, RatingRow } from "../getProfile";

type Tab = "overall" | "disciplines" | "attendance";
type Scope = "group" | "all";

const MEDALS = ["🥇", "🥈", "🥉"];

/** Места с учётом равенства (1, 2, 2, 4). */
const withPlaces = <T,>(rows: T[], same: (a: T, b: T) => boolean) => {
  const places: number[] = [];
  rows.forEach((r, i) => places.push(i > 0 && same(rows[i - 1], r) ? places[i - 1] : i + 1));
  return rows.map((r, i) => ({ ...r, place: places[i] }));
};

const Place = ({ place }: { place: number }) => (
  <span className="cab-place">{place <= 3 ? MEDALS[place - 1] : place}</span>
);

export const RatingSection = ({ data }: { data: RatingData }) => {
  const [tab, setTab] = useState<Tab>("disciplines");
  const [scope, setScope] = useState<Scope>(data.groupMembers ? "group" : "all");
  const [section, setSection] = useState(data.sections[0]?.value ?? "");
  const [disciplineId, setDisciplineId] = useState<number | null>(null);
  const [poolIndex, setPoolIndex] = useState(0);

  const members = useMemo(() => (data.groupMembers ? new Set(data.groupMembers) : null), [data.groupMembers]);
  const inScope = (id: number) => scope === "all" || !members || members.has(id);

  const sectionDisciplines = data.disciplines.filter((d) => d.section === section);
  const discipline =
    sectionDisciplines.find((d) => d.id === disciplineId) ?? sectionDisciplines[0] ?? null;
  const pool = discipline?.pools[Math.min(poolIndex, discipline.pools.length - 1)] ?? null;

  const boardRows = pool
    ? withPlaces(
      pool.rows.filter((r) => inScope(r.id)),
      (a: RatingRow, b: RatingRow) => a.value === b.value,
    )
    : [];

  const sectionIndex = data.sections.findIndex((s) => s.value === section);
  const shiftSection = (delta: number) => {
    const next = data.sections[(sectionIndex + delta + data.sections.length) % data.sections.length];
    if (next) {
      setSection(next.value);
      setDisciplineId(null);
      setPoolIndex(0);
    }
  };

  const person = (id: number) => {
    const p = data.people[id];
    return (
      <span className="cab-person">
        <i style={{ background: p?.color }}>{p?.emoji}</i>
        <span>{id === data.me ? `${p?.name ?? ""} (ты)` : (p?.name ?? "—")}</span>
      </span>
    );
  };

  const list = <T extends { id: number; place: number }>(
    rows: T[],
    right: (row: T) => React.ReactNode,
    empty: string,
  ) =>
      rows.length ? (
        <ol className="cab-board">
          {rows.map((r) => (
            <li key={r.id} className={r.id === data.me ? "cab-board-me" : undefined}>
              <Place place={r.place} />
              {person(r.id)}
              <span className="cab-right cab-num">{right(r)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="cab-empty">{empty}</p>
      );

  const overall = data.overall[scope === "group" && members ? "group" : "all"];
  const attendance = data.attendance[scope === "group" && members ? "group" : "all"];
  const myOverall = overall.find((r) => r.id === data.me);

  return (
    <section className="cab-card" id="rating">
      <div className="cab-card-head">
        <h2>Рейтинг</h2>
        {members && (
          <div className="cab-toggle" role="group" aria-label="Среди кого">
            <button type="button" aria-pressed={scope === "group"} onClick={() => setScope("group")}>
              Группа
            </button>
            <button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>
              Все
            </button>
          </div>
        )}
      </div>

      <div className="cab-tabs" role="tablist">
        {(
          [
            ["disciplines", "Дисциплины"],
            ["overall", "Общий зачёт"],
            ["attendance", "Посещаемость"],
          ] as const
        ).map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>
            {label}
          </button>
        ))}
      </div>

      {tab === "disciplines" &&
        (data.sections.length === 0 ? (
          <p className="cab-empty">Тренер ещё не добавил дисциплины.</p>
        ) : (
          <>
            <div className="cab-sections">
              <button type="button" className="cab-arrow" aria-label="Предыдущий раздел" onClick={() => shiftSection(-1)}>
                ‹
              </button>
              <div className="cab-scroll">
                {data.sections.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className="cab-pill"
                    aria-pressed={s.value === section}
                    onClick={() => {
                      setSection(s.value);
                      setDisciplineId(null);
                      setPoolIndex(0);
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <button type="button" className="cab-arrow" aria-label="Следующий раздел" onClick={() => shiftSection(1)}>
                ›
              </button>
            </div>

            <div className="cab-scroll cab-scroll--chips">
              {sectionDisciplines.map((d) => {
                const done = d.pools.some((p) => p.rows.some((r) => r.id === data.me));
                return (
                  <button
                    key={d.id}
                    type="button"
                    className="cab-pill cab-pill--small"
                    aria-pressed={d.id === discipline?.id}
                    onClick={() => {
                      setDisciplineId(d.id);
                      setPoolIndex(0);
                    }}
                  >
                    {d.chip}
                    {done && " ✓"}
                  </button>
                );
              })}
            </div>

            {discipline && (
              <>
                <div className="cab-board-title">
                  <b>{discipline.name}</b>
                  {discipline.pools.length > 1 && (
                    <div className="cab-toggle">
                      {discipline.pools.map((p, i) => (
                        <button key={p.pool ?? i} type="button" aria-pressed={i === poolIndex} onClick={() => setPoolIndex(i)}>
                          {p.pool} м
                        </button>
                      ))}
                    </div>
                  )}
                  {discipline.pools.length === 1 && pool?.pool && <span className="cab-muted">бассейн {pool.pool} м</span>}
                </div>
                {pool && !pool.rows.some((r) => r.id === data.me) && (
                  <div className="cab-alert cab-alert--info">
                    Ты ещё не сдавал(а) эту дисциплину — <a href="#results">добавь свой результат</a> 💪
                  </div>
                )}
                {list(boardRows, (r) => r.text, "Пока никто не сдал — будь первым! 🏁")}
              </>
            )}
          </>
        ))}

      {tab === "overall" && (
        <>
          <p className="cab-muted cab-hint">
            В каждой дисциплине ты получаешь столько очков, скольких ребят опередил, + 1.
            Больше дисциплин и выше места — больше очков.
          </p>
          {myOverall && (
            <div className="cab-alert cab-alert--info">
              Ты на {myOverall.place}-м месте из {overall.length} · {myOverall.points} очков
            </div>
          )}
          {list(overall, (r) => `${r.points} оч.`, "Пока нет результатов.")}
        </>
      )}

      {tab === "attendance" && (
        <>
          <p className="cab-muted cab-hint">
            Этот месяц: сколько тренировок пришёл из тех, что были. Заморозка не считается пропуском.
          </p>
          {list(
            attendance,
            (r) => `${r.attended}/${r.expected} · ${r.percent}%`,
            "В этом месяце тренировок ещё не было.",
          )}
        </>
      )}
    </section>
  );
};
