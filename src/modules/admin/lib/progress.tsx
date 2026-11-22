import React from "react";

import { relId } from "./crm";
import { STROKE_OPTIONS } from "./swim";

export type ResultPoint = {
  id: number;
  date: string;
  timeMs: number;
  kind: string;
};

export type ResultSeries = {
  key: string;
  name: string;
  pool: string;
  length: number;
  points: ResultPoint[];
  first: ResultPoint;
  last: ResultPoint;
  prev: ResultPoint | null;
  best: ResultPoint;
  /** Последний результат — лучший (и замеров больше одного). */
  isRecord: boolean;
};

type ResultDoc = {
  id: number;
  date: string;
  timeMs?: number | null;
  kind: string;
  pool: string;
  distance:
    | number
    | { id: number; name?: string | null; length: number; stroke: string };
};

const strokeOrder = (v: string) => STROKE_OPTIONS.findIndex((o) => o.value === v);

/**
 * Группирует результаты в серии "дистанция + бассейн" и считает первый/последний/лучший.
 * Ожидает результаты с populated `distance` (depth >= 1), отсортированные по дате по возрастанию.
 */
export const buildResultSeries = (docs: ResultDoc[]): ResultSeries[] => {
  const map = new Map<
    string,
    { name: string; pool: string; length: number; order: number; points: ResultPoint[] }
  >();

  for (const r of docs) {
    const d = typeof r.distance === "object" ? r.distance : null;
    if (!r.timeMs || !d) continue;
    const key = `${relId(r.distance)}-${r.pool}`;
    if (!map.has(key)) {
      map.set(key, {
        name: d.name ?? "",
        pool: r.pool,
        length: d.length,
        order: strokeOrder(d.stroke),
        points: [],
      });
    }
    map.get(key)!.points.push({ id: r.id, date: r.date, timeMs: r.timeMs, kind: r.kind });
  }

  return [...map.entries()]
    .sort(
      ([, a], [, b]) =>
        a.order - b.order || a.length - b.length || a.pool.localeCompare(b.pool),
    )
    .map(([key, s]) => {
      const pts = s.points;
      const last = pts[pts.length - 1];
      const best = pts.reduce((a, b) => (b.timeMs < a.timeMs ? b : a));
      return {
        key,
        name: s.name,
        pool: s.pool,
        length: s.length,
        points: pts,
        first: pts[0],
        last,
        prev: pts.length > 1 ? pts[pts.length - 2] : null,
        best,
        isRecord: pts.length > 1 && best.id === last.id,
      };
    });
};

type SparklineProps = {
  points: ResultPoint[];
  width?: number;
  height?: number;
  lineColor: string;
  goodColor: string;
  badColor: string;
};

/**
 * Мини-график: чем выше точка — тем быстрее (меньше время).
 */
export const Sparkline = ({
  points,
  width = 220,
  height = 48,
  lineColor,
  goodColor,
  badColor,
}: SparklineProps) => {
  if (points.length < 2) return null;
  const pad = 4;
  const times = points.map((p) => p.timeMs);
  const min = Math.min(...times);
  const max = Math.max(...times);
  const span = max - min || 1;
  const coords = points.map((p, i) => [
    pad + (i * (width - 2 * pad)) / (points.length - 1),
    pad + ((p.timeMs - min) / span) * (height - 2 * pad),
  ]);
  const last = coords[coords.length - 1];
  const lastDiff = times[times.length - 1] - times[times.length - 2];
  const lastColor = lastDiff < 0 ? goodColor : lastDiff > 0 ? badColor : lineColor;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Динамика времени"
      style={{ maxWidth: "100%" }}
    >
      <polyline
        points={coords.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        stroke={lineColor}
        strokeWidth={1.5}
      />
      {coords.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={2} fill={lineColor} />
      ))}
      <circle cx={last[0]} cy={last[1]} r={3.5} fill={lastColor} />
    </svg>
  );
};
