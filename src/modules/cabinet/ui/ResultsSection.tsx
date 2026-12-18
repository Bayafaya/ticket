import React from "react";

import { WaCalculator } from "@/modules/admin/components/WaCalculator";
import { plural } from "@/modules/admin/lib/crm";
import { type ResultSeries, Sparkline } from "@/modules/admin/lib/progress";
import {
  compareValues,
  formatResultDiff,
  formatResultWithUnit,
  type Measure,
} from "@/modules/admin/lib/swim";

import { ResultForm } from "./ResultForm";
import { deletePendingResult, submitResult } from "../actions";
import { shortDate } from "../format";
import type { Cabinet } from "../getCabinet";

const diffClass = (a: number, b: number, m: Measure) => {
  const cmp = compareValues(a, b, m);
  return cmp < 0 ? "cab-good" : cmp > 0 ? "cab-bad" : "";
};

const Diff = ({ a, b, m, label }: { a: number; b: number; m: Measure; label: string }) => (
  <li>
    <span className="cab-muted">{label}</span>
    <span className={`cab-right cab-num ${diffClass(a, b, m)}`}>{formatResultDiff(a - b, m)}</span>
  </li>
);

const POINTS: [string, string, string] = ["очко", "очка", "очков"];

/** «286 очков» — очки World Aquatics результата. */
const WaPoints = ({ value }: { value: number | null }) =>
  value === null ? null : (
    <span className="cab-wa" title="Очки World Aquatics: 1000 — мировой рекорд">
      {value} {plural(value, POINTS)}
    </span>
  );

const Series = ({ s }: { s: ResultSeries }) => {
  const { points, first, last, prev, best, isRecord, measure: m } = s;
  const fmt = (v: number) => formatResultWithUnit(v, m);
  const prevCmp = prev ? compareValues(last.value, prev.value, m) : 0;

  return (
    <div className="cab-series">
      <div className="cab-series-title">
        {s.name} {s.pool && <small>· бассейн {s.pool} м</small>}
      </div>

      <div className="cab-time">
        <b>{fmt(last.value)}</b>
        {isRecord ? (
          <span className="cab-badge cab-badge--good">Личный рекорд</span>
        ) : prev && prevCmp < 0 ? (
          <span className="cab-badge cab-badge--good">Лучше</span>
        ) : prev && prevCmp > 0 ? (
          <span className="cab-badge cab-badge--bad">Хуже</span>
        ) : null}
      </div>
      <div className="cab-muted">
        {shortDate(last.date)} · {points.length === 1 ? "первый замер" : `замеров: ${points.length}`}
        {last.waPoints !== null && " · "}
        <WaPoints value={last.waPoints} />
      </div>

      {points.length > 1 && (
        <div className="cab-spark">
          <Sparkline
            points={points}
            measure={m}
            width={320}
            height={64}
            lineColor="var(--accent)"
            goodColor="var(--good)"
            badColor="var(--bad)"
          />
        </div>
      )}

      {prev && (
        <ul className="cab-list">
          <Diff a={last.value} b={prev.value} m={m} label={`К прошлому (${fmt(prev.value)})`} />
          {points.length > 2 && (
            <Diff a={last.value} b={first.value} m={m} label={`К первому (${fmt(first.value)})`} />
          )}
          {!isRecord && (
            <Diff a={last.value} b={best.value} m={m} label={`К рекорду (${fmt(best.value)})`} />
          )}
        </ul>
      )}

      {points.length > 1 && (
        <details className="cab-details">
          <summary>Все результаты</summary>
          <ul className="cab-list">
            {[...points].reverse().map((p, i, arr) => {
              const older = arr[i + 1];
              return (
                <li key={p.id}>
                  <div>
                    <div className="cab-num">
                      <b>{fmt(p.value)}</b>
                      {p.id === best.id && " 🏆"}
                    </div>
                    <div className="cab-muted">
                      {shortDate(p.date)} · {p.kind === "competition" ? "соревнование" : "тренировка"}
                      {p.waPoints !== null && " · "}
                      <WaPoints value={p.waPoints} />
                    </div>
                  </div>
                  <span className={`cab-right cab-num ${older ? diffClass(p.value, older.value, m) : ""}`}>
                    {older ? formatResultDiff(p.value - older.value, m) : "—"}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
};

/** Результаты, которые ученик ввёл сам и которые ещё не проверил тренер. */
const PendingResults = ({
  token,
  pending,
}: {
  token: string;
  pending: Cabinet["resultForm"]["pending"];
}) => (
  <div className="cab-pending">
    <div className="cab-pending-title">⏳ На проверке у тренера ({pending.length})</div>
    <ul className="cab-list">
      {pending.map((r) => (
        <li key={r.id}>
          <div>
            <div>
              {r.name}
              {r.pool && <span className="cab-muted"> · {r.pool} м</span>}
            </div>
            <div className="cab-muted">
              {shortDate(r.date)} · {r.kind === "competition" ? "соревнование" : "тренировка"}
              {r.waPoints !== null && " · "}
              <WaPoints value={r.waPoints} />
            </div>
          </div>
          <div className="cab-right cab-pending-actions">
            <b className="cab-num">{r.text}</b>
            <form action={deletePendingResult.bind(null, token, r.id)}>
              <button type="submit" className="cab-link-button" aria-label="Удалить результат">
                Удалить
              </button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

export const ResultsSection = ({
  token,
  series,
  form,
}: {
  token: string;
  series: Cabinet["series"];
  form: Cabinet["resultForm"];
}) => (
  <section className="cab-card" id="results">
    <h2>Мои результаты</h2>
    {series.length === 0 ? (
      <p className="cab-empty">
        Результатов пока нет. Добавьте свои лучшие результаты
        {form.autoApprove ? " — они сразу появятся в рейтинге." : " — тренер проверит, и они появятся в рейтинге."}
      </p>
    ) : (
      series.map((s) => <Series key={s.key} s={s} />)
    )}
    {form.pending.length > 0 && <PendingResults token={token} pending={form.pending} />}
    <ResultForm data={form} submit={submitResult.bind(null, token)} />
    <details className="cab-details cab-add" id="points">
      <summary>🧮 Калькулятор очков</summary>
      <p className="cab-muted cab-calc-intro">
        Очки World Aquatics показывают, насколько результат близок к мировому рекорду: рекорд — 1000
        очков. По ним можно сравнивать разные стили и дистанции.
        {!form.wa.gender && " Очки у ваших результатов появятся, когда тренер отметит в карточке пол."}
      </p>
      <WaCalculator
        tables={form.wa.tables}
        today={form.today}
        defaultGender={form.wa.gender}
        className="cab-form"
      />
    </details>
  </section>
);
