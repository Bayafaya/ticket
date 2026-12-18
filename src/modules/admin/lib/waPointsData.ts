import type { Payload, PayloadRequest, Where } from "payload";

import { relId, toDayKey } from "./crm";
import { parseSwimTime } from "./swim";
import {
  BUILTIN_WA_TABLES,
  computeWaPoints,
  isWaCourse,
  isWaGender,
  pickWaTable,
  toHundredths,
  type WaCourse,
  type WaGender,
  waEventsFor,
  type WaTable,
} from "./waPoints";

/** Строка массива `tables` глобала «Очки World Aquatics» (времена — текстом, "1:49.36"). */
export type WaTableRow = {
  course?: string | null;
  gender?: string | null;
  validFrom?: string | null;
} & Record<string, unknown>;

export const parseWaTableRows = (rows: WaTableRow[] | null | undefined): WaTable[] =>
  (rows ?? []).flatMap((row) => {
    if (!isWaCourse(row.course) || !isWaGender(row.gender) || !row.validFrom) return [];
    const times: WaTable["times"] = {};
    for (const e of waEventsFor(row.course)) {
      const ms = parseSwimTime(typeof row[e.key] === "string" ? (row[e.key] as string) : null);
      if (ms) times[e.key] = toHundredths(ms);
    }
    return [{ course: row.course, gender: row.gender, validFrom: toDayKey(row.validFrom), times }];
  });

/** Таблицы базовых времён из админки (или встроенные, если там пусто). Кешируется на запрос. */
export const loadWaTables = async (payload: Payload, req?: PayloadRequest): Promise<WaTable[]> => {
  const cached = req?.context.waTables as WaTable[] | undefined;
  if (cached) return cached;
  const global = await payload
    .findGlobal({ slug: "wa-points", depth: 0, req })
    .catch(() => null);
  const parsed = parseWaTableRows(global?.tables as WaTableRow[] | undefined);
  const tables = parsed.length ? parsed : BUILTIN_WA_TABLES;
  if (req) req.context.waTables = tables;
  return tables;
};

const COMBOS: [WaCourse, WaGender][] = [
  ["25", "male"],
  ["25", "female"],
  ["50", "male"],
  ["50", "female"],
];

/** По одной действующей таблице на бассейн и пол — для калькулятора. */
export const currentWaTables = (tables: WaTable[], day: string) =>
  COMBOS.map(([course, gender]) => pickWaTable(tables, course, gender, day)).filter(
    (t): t is WaTable => Boolean(t),
  );

/**
 * Пересчитывает сохранённые очки результатов (`results.waPoints`) — после смены пола ученика,
 * стиля/длины дисциплины или таблиц базовых времён. Обновляет только изменившиеся.
 * Возвращает, сколько результатов обновлено.
 */
export const recomputeWaPoints = async (
  req: PayloadRequest,
  { where, tables }: { where?: Where; tables?: WaTable[] } = {},
) => {
  const { payload } = req;
  const results = await payload.find({
    collection: "results",
    where,
    depth: 0,
    pagination: false,
    select: { student: true, distance: true, pool: true, date: true, value: true, waPoints: true },
    req,
  });
  if (!results.docs.length) return 0;

  const studentIds = [...new Set(results.docs.map((r) => relId(r.student)).filter(Boolean))];
  const [waTables, distances, students] = await Promise.all([
    tables ?? loadWaTables(payload, req),
    payload.find({
      collection: "distances",
      depth: 0,
      pagination: false,
      select: { stroke: true, length: true, title: true },
      req,
    }),
    payload.find({
      collection: "students",
      where: { id: { in: studentIds } },
      depth: 0,
      pagination: false,
      select: { gender: true },
      context: { skipSubscriptionInfo: true },
      req,
    }),
  ]);
  const distanceById = new Map(distances.docs.map((d) => [d.id, d]));
  const genderById = new Map(students.docs.map((s) => [s.id, s.gender]));

  let updated = 0;
  for (const r of results.docs) {
    const waPoints = computeWaPoints({
      tables: waTables,
      gender: genderById.get(relId(r.student) as number),
      pool: r.pool,
      distance: distanceById.get(relId(r.distance) as number) ?? null,
      valueMs: r.value,
      day: toDayKey(r.date),
    });
    if ((r.waPoints ?? null) === waPoints) continue;
    await payload.update({
      collection: "results",
      id: r.id,
      data: { waPoints },
      depth: 0,
      // Results.beforeChange не пересчитывает остальное — меняем только очки
      context: { waPointsOnly: true },
      req,
    });
    updated++;
  }
  return updated;
};
