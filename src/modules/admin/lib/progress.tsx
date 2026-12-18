import React from "react";

import { relId } from "./crm";
import { compareValues, lowerIsBetter, type Measure, STROKE_OPTIONS, toMeasure } from "./swim";

export type ResultPoint = {
  id: number;
  date: string;
  /** Мс для времени, раз, метры — см. measure серии. */
  value: number;
  kind: string;
  /** Очки World Aquatics (только у официальных дистанций и при указанном поле). */
  waPoints: number | null;
};

export type ResultSeries = {
  key: string;
  name: string;
  pool: string | null;
  length: number | null;
  measure: Measure;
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
  value?: number | null;
  kind: string;
  pool?: string | null;
  waPoints?: number | null;
  distance:
    | number
    | {
      id: number;
      name?: string | null;
      length?: number | null;
      stroke: string;
      measure?: string | null;
    };
};

const strokeOrder = (v: string) => STROKE_OPTIONS.findIndex((o) => o.value === v);

/**
 * Группирует результаты в серии "дисциплина + бассейн" и считает первый/последний/лучший.
 * Ожидает результаты с populated `distance` (depth >= 1), отсортированные по дате по возрастанию.
 */
export const buildResultSeries = (docs: ResultDoc[]): ResultSeries[] => {
  const map = new Map<
    string,
    {
      name: string;
      pool: string | null;
      length: number | null;
      measure: Measure;
      order: number;
      points: ResultPoint[];
    }
  >();

  for (const r of docs) {
    const d = typeof r.distance === "object" ? r.distance : null;
    if (!r.value || !d) continue;
    const pool = r.pool ?? null;
    const key = `${relId(r.distance)}-${pool ?? "-"}`;
    if (!map.has(key)) {
      map.set(key, {
        name: d.name ?? "",
        pool,
        length: d.length ?? null,
        measure: toMeasure(d.measure),
        order: strokeOrder(d.stroke),
        points: [],
      });
    }
    map.get(key)!.points.push({
      id: r.id,
      date: r.date,
      value: r.value,
      kind: r.kind,
      waPoints: r.waPoints ?? null,
    });
  }

  return [...map.entries()]
    .sort(
      ([, a], [, b]) =>
        a.order - b.order ||
        (a.length ?? 0) - (b.length ?? 0) ||
        a.name.localeCompare(b.name) ||
        (a.pool ?? "").localeCompare(b.pool ?? ""),
    )
    .map(([key, s]) => {
      const pts = s.points;
      const last = pts[pts.length - 1];
      const best = pts.reduce((a, b) => (compareValues(b.value, a.value, s.measure) < 0 ? b : a));
      return {
        key,
        name: s.name,
        pool: s.pool,
        length: s.length,
        measure: s.measure,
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
  measure: Measure;
  width?: number;
  height?: number;
  lineColor: string;
  goodColor: string;
  badColor: string;
};

/**
 * Мини-график: чем выше точка — тем лучше результат
 * (для времени — быстрее, для раз и метров — больше).
 */
export const Sparkline = ({
  points,
  measure,
  width = 220,
  height = 48,
  lineColor,
  goodColor,
  badColor,
}: SparklineProps) => {
  if (points.length < 2) return null;
  const pad = 4;
  const values = points.map((p) => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  // 0 — лучший результат (наверху), 1 — худший (внизу)
  const worse = (v: number) => (lowerIsBetter(measure) ? v - min : max - v) / span;
  const coords = points.map((p, i) => [
    pad + (i * (width - 2 * pad)) / (points.length - 1),
    pad + worse(p.value) * (height - 2 * pad),
  ]);
  const last = coords[coords.length - 1];
  const cmp = compareValues(values[values.length - 1], values[values.length - 2], measure);
  const lastColor = cmp < 0 ? goodColor : cmp > 0 ? badColor : lineColor;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Динамика результата"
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
