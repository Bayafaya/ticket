"use client";

import React, { useState } from "react";

import { parseSwimTime } from "../lib/swim";
import {
  formatHundredths,
  pickWaTable,
  toHundredths,
  type WaCourse,
  type WaEventKey,
  waEventsFor,
  type WaGender,
  waPoints,
  type WaTable,
  waTimeForPoints,
} from "../lib/waPoints";

type Props = {
  tables: WaTable[];
  /** Сегодня ("YYYY-MM-DD") — по нему выбирается действующая таблица. */
  today: string;
  defaultGender?: WaGender | null;
  /** Дополнительный класс корня: в кабинете — `cab-form` (его стили полей). */
  className?: string;
};

const STROKE_GROUPS = [
  { stroke: "freestyle", label: "Вольный стиль" },
  { stroke: "backstroke", label: "На спине" },
  { stroke: "breaststroke", label: "Брасс" },
  { stroke: "butterfly", label: "Баттерфляй" },
  { stroke: "medley", label: "Комплекс" },
];

const LADDER = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];

const plural = (n: number) => {
  const a = n % 10;
  const b = n % 100;
  if (a === 1 && b !== 11) return "очко";
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return "очка";
  return "очков";
};

const shortDay = (key: string) => key.split("-").reverse().join(".");

/** Калькулятор очков World Aquatics: время → очки и очки → нужное время. */
export const WaCalculator = ({ tables, today, defaultGender, className = "" }: Props) => {
  const [gender, setGender] = useState<WaGender>(defaultGender ?? "male");
  const [course, setCourse] = useState<WaCourse>("25");
  const [eventKey, setEventKey] = useState<WaEventKey>("free50");
  const [time, setTime] = useState("");
  const [target, setTarget] = useState("");

  const events = waEventsFor(course);
  // 100 к/п нет на 50-метровке — берём первую дистанцию
  const event = events.find((e) => e.key === eventKey) ?? events[0];
  const table = pickWaTable(tables, course, gender, today);
  const base = table?.times[event.key] ?? null;

  const ms = parseSwimTime(time);
  const points = base && ms ? waPoints(base, toHundredths(ms)) : null;
  const goal = Math.trunc(Number(target));
  const need = base && goal > 0 && goal <= 2000 ? waTimeForPoints(base, goal) : null;

  return (
    <div className={`wa-calc ${className}`.trim()}>
      <div className="wa-calc-row">
        <label>
          <span>Пол</span>
          <select value={gender} onChange={(e) => setGender(e.target.value as WaGender)}>
            <option value="male">Мужчины</option>
            <option value="female">Женщины</option>
          </select>
        </label>
        <label>
          <span>Бассейн</span>
          <select value={course} onChange={(e) => setCourse(e.target.value as WaCourse)}>
            <option value="25">25 м</option>
            <option value="50">50 м</option>
          </select>
        </label>
      </div>

      <label>
        <span>Дистанция</span>
        <select value={event.key} onChange={(e) => setEventKey(e.target.value as WaEventKey)}>
          {STROKE_GROUPS.map((g) => (
            <optgroup key={g.stroke} label={g.label}>
              {events
                .filter((e) => e.stroke === g.stroke)
                .map((e) => (
                  <option key={e.key} value={e.key}>
                    {e.length} м {g.label.toLowerCase()}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>

      {!base ? (
        <p className="wa-calc-note">Для этой таблицы не указано базовое время.</p>
      ) : (
        <>
          <div className="wa-calc-row">
            <label>
              <span>Время</span>
              <input
                value={time}
                onChange={(e) => setTime(e.target.value)}
                placeholder="1:05.32"
                autoComplete="off"
              />
              <output className="wa-calc-out">
                {!time.trim() ? (
                  "\u00a0"
                ) : points === null ? (
                  <small>Формат: 32.15 или 1:05.32</small>
                ) : (
                  <>
                    <b>{points}</b> {plural(points)}
                  </>
                )}
              </output>
            </label>
            <label>
              <span>Цель, очков</span>
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value.replace(/\D/g, ""))}
                placeholder="500"
                inputMode="numeric"
                autoComplete="off"
              />
              <output className="wa-calc-out">
                {need ? (
                  <>
                    <b>{formatHundredths(need)}</b> <small>или быстрее</small>
                  </>
                ) : (
                  "\u00a0"
                )}
              </output>
            </label>
          </div>

          <div className="wa-calc-ladder" aria-label="Сколько нужно проплыть на очки">
            {LADDER.map((p) => {
              const t = waTimeForPoints(base, p);
              return (
                <div key={p} className={points !== null && points >= p ? "is-done" : ""}>
                  <span>{p}</span>
                  <b>{t ? formatHundredths(t) : "—"}</b>
                </div>
              );
            })}
          </div>

          <p className="wa-calc-note">
            1000 очков — {formatHundredths(base)} (базовое время World Aquatics). Таблица {course} м,{" "}
            {gender === "female" ? "женщины" : "мужчины"}, действует с {shortDay(table!.validFrom)}.
          </p>
        </>
      )}
    </div>
  );
};
