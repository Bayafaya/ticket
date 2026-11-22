import type { UIFieldServerProps } from "payload";
import React from "react";

import { formatDay } from "../lib/crm";
import { buildResultSeries, type ResultSeries, Sparkline } from "../lib/progress";
import { formatSwimDiff, formatSwimTime } from "../lib/swim";

const GOOD = "var(--theme-success-500, #2e7d32)";
const BAD = "var(--theme-error-500, #c62828)";
const MUTED = "var(--theme-elevation-500)";

const diffColor = (diff: number) => (diff < 0 ? GOOD : diff > 0 ? BAD : MUTED);

const Diff = ({ ms }: { ms: number }) => (
  <span style={{ color: diffColor(ms), fontWeight: 600 }}>{formatSwimDiff(ms)}</span>
);

const cell: React.CSSProperties = { padding: "4px 12px 4px 0", whiteSpace: "nowrap" };

const SeriesCard = ({ s }: { s: ResultSeries }) => {
  const { points: pts, first, last, prev, best, isRecord } = s;

  return (
    <div
      style={{
        border: "1px solid var(--theme-elevation-150)",
        borderRadius: 6,
        padding: 16,
        marginBottom: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>
            {s.name} <span style={{ color: MUTED, fontWeight: 400 }}>· бассейн {s.pool} м</span>
          </div>
          <div style={{ marginTop: 6, fontSize: 22, fontWeight: 700 }}>
            {formatSwimTime(last.timeMs)}{" "}
            {isRecord && <span style={{ color: GOOD, fontSize: 13 }}>личный рекорд</span>}
          </div>
          <div style={{ color: MUTED, fontSize: 13 }}>
            последний, {formatDay(last.date)} · всего замеров: {pts.length}
          </div>
        </div>
        <Sparkline
          points={pts}
          lineColor="var(--theme-elevation-600)"
          goodColor={GOOD}
          badColor={BAD}
        />
      </div>

      <table style={{ marginTop: 12, borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {prev && (
            <tr>
              <td style={cell}>К прошлому ({formatSwimTime(prev.timeMs)}, {formatDay(prev.date)})</td>
              <td style={cell}><Diff ms={last.timeMs - prev.timeMs} /></td>
            </tr>
          )}
          {pts.length > 2 && (
            <tr>
              <td style={cell}>К первому ({formatSwimTime(first.timeMs)}, {formatDay(first.date)})</td>
              <td style={cell}><Diff ms={last.timeMs - first.timeMs} /></td>
            </tr>
          )}
          {!isRecord && pts.length > 1 && (
            <tr>
              <td style={cell}>К лучшему ({formatSwimTime(best.timeMs)}, {formatDay(best.date)})</td>
              <td style={cell}><Diff ms={last.timeMs - best.timeMs} /></td>
            </tr>
          )}
        </tbody>
      </table>

      {pts.length > 1 && (
        <details style={{ marginTop: 8, fontSize: 13 }}>
          <summary style={{ cursor: "pointer", color: MUTED }}>Все результаты</summary>
          <table style={{ marginTop: 8, borderCollapse: "collapse" }}>
            <tbody>
              {[...pts].reverse().map((p, i, arr) => {
                const older = arr[i + 1];
                return (
                  <tr key={p.id}>
                    <td style={cell}>{formatDay(p.date)}</td>
                    <td style={{ ...cell, fontWeight: 600 }}>{formatSwimTime(p.timeMs)}</td>
                    <td style={cell}>{older ? <Diff ms={p.timeMs - older.timeMs} /> : "—"}</td>
                    <td style={{ ...cell, color: MUTED }}>
                      {p.kind === "competition" ? "соревнование" : "тренировка"}
                      {p.id === best.id ? " · лучший" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
};

export const StudentProgress = async ({ id, payload, req }: UIFieldServerProps) => {
  if (!id) {
    return <p style={{ color: MUTED }}>Сохраните ученика, чтобы добавлять результаты.</p>;
  }

  const { docs } = await payload.find({
    collection: "results",
    where: { student: { equals: id } },
    sort: ["date", "id"],
    depth: 1,
    pagination: false,
    req,
  });

  const series = buildResultSeries(docs);

  return (
    <div style={{ marginBottom: 24 }}>
      <h3 style={{ marginBottom: 12 }}>Динамика</h3>
      {series.length === 0 ? (
        <p style={{ color: MUTED }}>Результатов пока нет — добавьте их в списке ниже.</p>
      ) : (
        series.map((s) => <SeriesCard key={s.key} s={s} />)
      )}
    </div>
  );
};
