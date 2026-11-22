import React from "react";

import { type ResultSeries, Sparkline } from "@/modules/admin/lib/progress";
import { formatSwimDiff, formatSwimTime } from "@/modules/admin/lib/swim";

import { shortDate } from "../format";
import type { Cabinet } from "../getCabinet";

const Diff = ({ ms, label }: { ms: number; label: string }) => {
  const cls = ms < 0 ? "cab-good" : ms > 0 ? "cab-bad" : "";
  return (
    <li>
      <span className="cab-muted">{label}</span>
      <span className={`cab-right cab-num ${cls}`}>{formatSwimDiff(ms)}</span>
    </li>
  );
};

const Series = ({ s }: { s: ResultSeries }) => {
  const { points, first, last, prev, best, isRecord } = s;
  const prevDiff = prev ? last.timeMs - prev.timeMs : 0;

  return (
    <div className="cab-series">
      <div className="cab-series-title">
        {s.name} <small>· бассейн {s.pool} м</small>
      </div>

      <div className="cab-time">
        <b>{formatSwimTime(last.timeMs)}</b>
        {isRecord ? (
          <span className="cab-badge cab-badge--good">Личный рекорд</span>
        ) : prev && prevDiff < 0 ? (
          <span className="cab-badge cab-badge--good">Лучше</span>
        ) : prev && prevDiff > 0 ? (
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
          <Diff ms={last.timeMs - prev.timeMs} label={`К прошлому (${formatSwimTime(prev.timeMs)})`} />
          {points.length > 2 && (
            <Diff
              ms={last.timeMs - first.timeMs}
              label={`К первому (${formatSwimTime(first.timeMs)})`}
            />
          )}
          {!isRecord && (
            <Diff ms={last.timeMs - best.timeMs} label={`К рекорду (${formatSwimTime(best.timeMs)})`} />
          )}
        </ul>
      )}

      {points.length > 1 && (
        <details className="cab-details">
          <summary>Все результаты</summary>
          <ul className="cab-list">
            {[...points].reverse().map((p, i, arr) => {
              const older = arr[i + 1];
              const d = older ? p.timeMs - older.timeMs : 0;
              return (
                <li key={p.id}>
                  <div>
                    <div className="cab-num">
                      <b>{formatSwimTime(p.timeMs)}</b>
                      {p.id === best.id && " 🏆"}
                    </div>
                    <div className="cab-muted">
                      {shortDate(p.date)} · {p.kind === "competition" ? "соревнование" : "тренировка"}
                    </div>
                  </div>
                  <span className={`cab-right cab-num ${d < 0 ? "cab-good" : d > 0 ? "cab-bad" : ""}`}>
                    {older ? formatSwimDiff(d) : "—"}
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
    <h2>Результаты</h2>
    {series.length === 0 ? (
      <p className="cab-empty">Результатов пока нет — тренер добавит их после замеров.</p>
    ) : (
      series.map((s) => <Series key={s.key} s={s} />)
    )}
  </section>
);
