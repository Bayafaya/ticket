import { APIError, type CollectionConfig, type PayloadRequest } from "payload";

import { formatDay, relId, toDayKey } from "../lib/crm";
import {
  compareValues,
  formatResultDiff,
  formatResultValue,
  isDryland,
  MEASURE_HINT,
  type Measure,
  parseResultValue,
  POOL_OPTIONS,
  RESULT_KIND_OPTIONS,
  RESULT_SOURCE_OPTIONS,
  toMeasure,
} from "../lib/swim";
import { computeWaPoints } from "../lib/waPoints";
import { loadWaTables } from "../lib/waPointsData";

type DistanceInfo = {
  name: string;
  measure: Measure;
  stroke: string;
  length: number | null;
  title: string | null;
};

/** Дисциплина результата (с кешем на время запроса — список результатов читает её для каждой строки). */
const loadDistance = async (
  req: PayloadRequest,
  id: number | string | null,
): Promise<DistanceInfo | null> => {
  if (id === null) return null;
  let cache = req.context.distanceCache as Map<string, DistanceInfo | null> | undefined;
  if (!cache) {
    cache = new Map();
    req.context.distanceCache = cache;
  }
  const key = String(id);
  if (!cache.has(key)) {
    const d = await req.payload
      .findByID({ collection: "distances", id, depth: 0, req })
      .catch(() => null);
    cache.set(
      key,
      d
        ? {
          name: d.name ?? "",
          measure: toMeasure(d.measure),
          stroke: d.stroke,
          length: d.length ?? null,
          title: d.title ?? null,
        }
        : null,
    );
  }
  return cache.get(key) ?? null;
};

export const ResultsCollection: CollectionConfig = {
  slug: "results",
  labels: { singular: "Результат", plural: "Результаты" },
  admin: {
    useAsTitle: "title",
    group: "CRM",
    defaultColumns: ["date", "student", "distance", "valueText", "pool", "waPoints", "change", "approved"],
    description:
      "Результаты учеников по дисциплинам: время заплыва, количество раз, метры. " +
      "Из них строится рейтинг в кабинете; динамика — в карточке ученика, вкладка «Результаты». " +
      "Результаты, которые ученики ввели сами, попадают в рейтинг после проверки: отметьте нужные " +
      "галочками → «Редактировать» → «Проверен» → Сохранить.",
  },
  defaultSort: "-date",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req, context }) => {
        // Пересчёт очков (recomputeWaPoints) — остальное не трогаем
        if (context.waPointsOnly) return incoming;

        const data = { ...(originalDoc ?? {}), ...incoming };

        const studentId = relId(data.student);
        const [student, distance] = await Promise.all([
          studentId
            ? req.payload.findByID({
              collection: "students",
              id: studentId,
              depth: 0,
              req,
              context: { skipSubscriptionInfo: true },
            })
            : null,
          loadDistance(req, relId(data.distance)),
        ]);

        const measure = distance?.measure ?? "time";
        const value = parseResultValue(data.valueText, measure);
        if (!value) {
          throw new APIError(
            `Неверный формат результата. ${MEASURE_HINT[measure]}`,
            400,
            null,
            true,
          );
        }

        const valueText = formatResultValue(value, measure);
        // На суше бассейн не имеет смысла
        const pool = isDryland(distance?.stroke) ? null : (data.pool ?? "25");
        const waPoints = computeWaPoints({
          tables: await loadWaTables(req.payload, req),
          gender: student?.gender,
          pool,
          distance,
          valueMs: value,
          day: toDayKey(data.date ?? new Date()),
        });
        return {
          ...incoming,
          valueText,
          value,
          pool,
          waPoints,
          title: `${student?.fullName ?? "—"} · ${distance?.name ?? "—"} · ${valueText} · ${formatDay(
            data.date,
          )}`,
        };
      },
    ],
  },
  fields: [
    {
      name: "title",
      type: "text",
      admin: { hidden: true },
    },
    {
      type: "row",
      fields: [
        {
          name: "student",
          type: "relationship",
          label: "Ученик",
          relationTo: "students",
          required: true,
          index: true,
        },
        {
          name: "distance",
          type: "relationship",
          label: "Дисциплина",
          relationTo: "distances",
          required: true,
          index: true,
          filterOptions: { isActive: { equals: true } },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "date",
          type: "date",
          label: "Дата",
          required: true,
          index: true,
          defaultValue: () => new Date().toISOString(),
          admin: {
            date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
          },
        },
        {
          name: "valueText",
          type: "text",
          label: "Результат",
          required: true,
          admin: {
            placeholder: "1:05.32",
            description: "Время: 32.15 или 1:05.32 · раз: 25 · метры: 18.5",
          },
        },
        {
          name: "pool",
          type: "select",
          label: "Бассейн",
          options: POOL_OPTIONS,
          defaultValue: "25",
          admin: { description: "Для ОФП не нужен" },
        },
        {
          name: "kind",
          type: "select",
          label: "Где",
          options: RESULT_KIND_OPTIONS,
          defaultValue: "training",
          required: true,
        },
      ],
    },
    {
      // Числовое значение для сравнения: мс для времени, раз, метры.
      // Что лучше — меньше или больше — определяет measure дисциплины.
      name: "value",
      type: "number",
      label: "Значение",
      index: true,
      admin: { hidden: true },
    },
    {
      name: "change",
      type: "text",
      label: "К прошлому",
      virtual: true,
      admin: { readOnly: true, position: "sidebar" },
      hooks: {
        afterRead: [
          async ({ data, req }) => {
            if (!data?.id || !data.value || !data.date) return null;

            // Предыдущий результат того же ученика в той же дисциплине и бассейне
            const { docs } = await req.payload.find({
              collection: "results",
              where: {
                and: [
                  { student: { equals: relId(data.student) } },
                  { distance: { equals: relId(data.distance) } },
                  data.pool ? { pool: { equals: data.pool } } : { pool: { exists: false } },
                  { id: { not_equals: data.id } },
                  // Непроверенные (от учеников) не считаются «прошлым» результатом
                  { approved: { not_equals: false } },
                  {
                    or: [
                      { date: { less_than: data.date } },
                      {
                        and: [
                          { date: { equals: data.date } },
                          { id: { less_than: data.id } },
                        ],
                      },
                    ],
                  },
                ],
              },
              sort: ["-date", "-id"],
              depth: 0,
              limit: 1,
              req,
            });

            const prev = docs[0];
            if (!prev?.value) return "Первый результат";
            const measure = (await loadDistance(req, relId(data.distance)))?.measure ?? "time";
            const cmp = compareValues(data.value, prev.value, measure);
            const word = cmp < 0 ? "лучше" : cmp > 0 ? "хуже" : "так же";
            return `${formatResultDiff(data.value - prev.value, measure)} (${word})`;
          },
        ],
      },
    },
    {
      // Хранится, чтобы сортировать список по очкам. Пересчитывается в beforeChange и в
      // recomputeWaPoints (смена пола ученика, дисциплины, таблиц) — руками не меняется.
      name: "waPoints",
      type: "number",
      label: "Очки WA",
      admin: {
        readOnly: true,
        position: "sidebar",
        description:
          "Очки World Aquatics — считаются сами по таблице, действовавшей в день заплыва. " +
          "Пусто, если у ученика не указан пол или дистанция не официальная (25 м, упражнения, ОФП).",
      },
    },
    {
      name: "approved",
      type: "checkbox",
      label: "Проверен",
      defaultValue: true,
      index: true,
      admin: {
        position: "sidebar",
        description:
          "Результаты, которые ученик ввёл сам, ждут проверки и до неё не попадают в рейтинг, " +
          "награды и динамику.",
      },
    },
    {
      name: "source",
      type: "select",
      label: "Кто внёс",
      options: RESULT_SOURCE_OPTIONS,
      defaultValue: "coach",
      admin: { position: "sidebar", readOnly: true },
    },
    {
      name: "notes",
      type: "textarea",
      label: "Заметки",
      admin: { description: "Ученик не видит. Комментарий ученика к результату тоже пишется сюда." },
    },
  ],
};
