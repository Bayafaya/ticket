import { APIError, type CollectionConfig } from "payload";

import {
  disciplineName,
  isSwimStroke,
  MEASURE_OPTIONS,
  STROKE_OPTIONS,
  toMeasure,
} from "../lib/swim";
import { recomputeWaPoints } from "../lib/waPointsData";

const fail = (message: string) => new APIError(message, 400, null, true);

/**
 * Дисциплины рейтинга: заплывы (длина + стиль), упражнения в воде и ОФП.
 * Слаг остался `distances` (исторически — «Дистанции»), чтобы не переименовывать таблицы.
 */
export const DistancesCollection: CollectionConfig = {
  slug: "distances",
  labels: { singular: "Дисциплина", plural: "Дисциплины" },
  admin: {
    useAsTitle: "name",
    group: "Настройки",
    defaultColumns: ["name", "stroke", "measure", "isActive"],
    description:
      "Заплывы, упражнения и ОФП, по которым строится рейтинг. " +
      "Новая дисциплина сразу появляется у учеников в рейтинге и в прогрессе «Пройдено дисциплин».",
  },
  defaultSort: "length",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req }) => {
        const data = { ...(originalDoc ?? {}), ...incoming };
        const swim = isSwimStroke(data.stroke);

        if (swim && !data.length) throw fail("Для заплыва укажите длину, м");
        if (!swim && !data.title?.trim()) {
          throw fail("Укажите название, например «ноги кролем» или «Отжимания»");
        }

        // Заплыв всегда на время; у остальных — как выбрал тренер
        const measure = swim ? "time" : toMeasure(data.measure);
        const name = disciplineName(data);

        if (originalDoc?.id && toMeasure(originalDoc.measure) !== measure) {
          const { totalDocs } = await req.payload.count({
            collection: "results",
            where: { distance: { equals: originalDoc.id } },
            req,
          });
          if (totalDocs > 0) {
            throw fail(
              `По дисциплине уже есть результаты (${totalDocs}) — нельзя менять, что измеряется. Создайте новую дисциплину.`,
            );
          }
        }

        const { docs } = await req.payload.find({
          collection: "distances",
          where: {
            and: [
              { name: { equals: name } },
              ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
            ],
          },
          depth: 0,
          limit: 1,
          req,
        });
        if (docs.length) throw fail(`Дисциплина «${name}» уже существует`);

        return { ...incoming, name, measure, title: data.title?.trim() || null };
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        // Очки World Aquatics зависят от стиля и длины
        const changed = (["stroke", "length", "title"] as const).some(
          (k) => (previousDoc?.[k] ?? null) !== (doc[k] ?? null),
        );
        if (operation === "update" && changed) {
          await recomputeWaPoints(req, { where: { distance: { equals: doc.id } } });
        }
        return doc;
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const { totalDocs } = await req.payload.count({
          collection: "results",
          where: { distance: { equals: id } },
          req,
        });
        if (totalDocs > 0) {
          throw fail(
            `По дисциплине есть результаты (${totalDocs}). Снимите галочку «Используется» вместо удаления.`,
          );
        }
      },
    ],
  },
  fields: [
    {
      name: "name",
      type: "text",
      label: "Название",
      index: true,
      admin: {
        readOnly: true,
        description: "Заполняется автоматически: «100 м в/с», «25 м ноги кролем», «Отжимания»",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "stroke",
          type: "select",
          label: "Раздел",
          required: true,
          options: STROKE_OPTIONS,
          admin: { description: "Вкладка, в которой дисциплина видна в рейтинге" },
        },
        {
          name: "length",
          type: "number",
          label: "Длина, м",
          min: 1,
          admin: {
            placeholder: "100",
            description: "Обязательна для заплывов; для ОФП — по желанию (бег 1000 м)",
          },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "title",
          type: "text",
          label: "Название упражнения",
          admin: {
            placeholder: "ноги кролем",
            description: "Для упражнений и ОФП обязательно. Для заплыва — пусто.",
          },
        },
        {
          name: "measure",
          type: "select",
          label: "Что измеряем",
          options: MEASURE_OPTIONS,
          defaultValue: "time",
          admin: {
            description: "У заплывов всегда время (меньше — лучше)",
            condition: (data) => !isSwimStroke(data?.stroke),
          },
        },
      ],
    },
    {
      name: "isActive",
      type: "checkbox",
      label: "Используется",
      defaultValue: true,
      admin: {
        position: "sidebar",
        description:
          "Выключенная дисциплина не предлагается при вводе результата и не входит в рейтинг.",
      },
    },
  ],
};
