import React from "react";

import { type ResultSeries, Sparkline } from "@/modules/admin/lib/progress";
import {
  compareValues,
  formatResultDiff,
  formatResultWithUnit,
  type Measure,
} from "@/modules/admin/lib/swim";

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

export const ResultsSection = ({ series }: { series: Cabinet["series"] }) => (
  <section className="cab-card" id="results">
    <h2>Мои результаты</h2>
    {series.length === 0 ? (
      <p className="cab-empty">Результатов пока нет — тренер добавит их после замеров.</p>
    ) : (
      series.map((s) => <Series key={s.key} s={s} />)
    )}
  </section>
);
