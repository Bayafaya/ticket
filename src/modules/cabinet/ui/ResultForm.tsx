"use client";

import React, { useActionState, useEffect, useMemo, useState } from "react";

import { plural } from "@/modules/admin/lib/crm";
import { parseSwimTime } from "@/modules/admin/lib/swim";
import { computeWaPoints } from "@/modules/admin/lib/waPoints";

import type { ResultFormState } from "../actions";
import type { Cabinet } from "../getCabinet";

type Data = Cabinet["resultForm"];

type Props = {
  data: Data;
  submit: (prev: ResultFormState, form: FormData) => Promise<ResultFormState>;
};

/** «Добавить свой результат»: дисциплина, результат, бассейн, где, дата, комментарий. */
export const ResultForm = ({ data, submit }: Props) => {
  const [state, action, pending] = useActionState(submit, null);
  const [distance, setDistance] = useState("");
  const [value, setValue] = useState("");
  const [pool, setPool] = useState("25");
  const [kind, setKind] = useState("training");
  const [date, setDate] = useState(data.today);
  const [comment, setComment] = useState("");

  const selected = data.disciplines.find((d) => String(d.id) === distance) ?? null;
  // Подсказка «≈ 286 очков» — тем же расчётом, что и на сервере
  const waPoints = selected?.isTime
    ? computeWaPoints({
      tables: data.wa.tables,
      gender: data.wa.gender,
      pool,
      distance: selected,
      valueMs: parseSwimTime(value),
      day: date || data.today,
    })
    : null;

  // Разделы в порядке вкладок рейтинга: В/с, Н/с, …, ОФП
  const sections = useMemo(() => {
    const map = new Map<string, Data["disciplines"]>();
    for (const d of data.disciplines) map.set(d.section, [...(map.get(d.section) ?? []), d]);
    return [...map.entries()];
  }, [data.disciplines]);

  // Успешно отправили — очищаем результат и комментарий, дисциплину и дату оставляем
  useEffect(() => {
    if (state?.ok) {
      setValue("");
      setComment("");
    }
  }, [state]);

  if (!data.disciplines.length) return null;

  return (
    <details className="cab-details cab-add">
      <summary>➕ Добавить свой результат</summary>
      <form action={action} className="cab-form">
        <label>
          <span>Дисциплина</span>
          <select
            name="distance"
            required
            value={distance}
            onChange={(e) => setDistance(e.target.value)}
          >
            <option value="" disabled>
              Выберите…
            </option>
            {sections.map(([section, list]) => (
              <optgroup key={section} label={section}>
                {list.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label>
          <span>Результат</span>
          <input
            name="value"
            required
            autoComplete="off"
            inputMode={selected?.isTime ? "text" : "decimal"}
            placeholder={selected ? (selected.isTime ? "1:05.32" : "25") : "Сначала выберите дисциплину"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          {selected && (
            <small>
              {selected.hint}
              {waPoints !== null && (
                <b className="cab-wa"> · это {waPoints} {plural(waPoints, ["очко", "очка", "очков"])}</b>
              )}
            </small>
          )}
        </label>

        <div className="cab-form-row">
          {!selected?.dryland && (
            <label>
              <span>Бассейн</span>
              <select name="pool" value={pool} onChange={(e) => setPool(e.target.value)}>
                <option value="25">25 м</option>
                <option value="50">50 м</option>
              </select>
            </label>
          )}
          <label>
            <span>Где</span>
            <select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="training">Тренировка</option>
              <option value="competition">Соревнование</option>
            </select>
          </label>
        </div>

        <label>
          <span>Дата</span>
          <input
            type="date"
            name="date"
            required
            max={data.today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        <label>
          <span>Комментарий (необязательно)</span>
          <input
            name="comment"
            maxLength={200}
            placeholder="Например: первенство города"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>

        <button type="submit" className="cab-button" disabled={pending}>
          {pending ? "Отправляю…" : data.autoApprove ? "Добавить" : "Отправить тренеру"}
        </button>
        {!data.autoApprove && (
          <p className="cab-muted cab-form-note">
            Тренер проверит результат — после этого он появится в рейтинге и наградах.
          </p>
        )}
        {state && (
          <div className={`cab-alert ${state.ok ? "cab-alert--good" : "cab-alert--bad"}`} role="status">
            {state.message}
          </div>
        )}
      </form>
    </details>
  );
};
