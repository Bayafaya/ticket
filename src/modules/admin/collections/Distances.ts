import { APIError, type CollectionConfig } from "payload";

import { distanceName, STROKE_OPTIONS } from "../lib/swim";

export const DistancesCollection: CollectionConfig = {
  slug: "distances",
  labels: { singular: "Дистанция", plural: "Дистанции" },
  admin: {
    useAsTitle: "name",
    group: "Настройки",
    defaultColumns: ["name", "length", "stroke", "isActive"],
  },
  defaultSort: "length",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req }) => {
        const data = { ...(originalDoc ?? {}), ...incoming };

        // Одна дистанция = одна пара "метры + стиль"
        const { docs } = await req.payload.find({
          collection: "distances",
          where: {
            and: [
              { length: { equals: data.length } },
              { stroke: { equals: data.stroke } },
              ...(originalDoc?.id ? [{ id: { not_equals: originalDoc.id } }] : []),
            ],
          },
          depth: 0,
          limit: 1,
          req,
        });
        if (docs.length) {
          throw new APIError(
            `Дистанция «${docs[0].name}» уже существует`,
            400,
            null,
            true,
          );
        }

        return { ...incoming, name: distanceName(data.length, data.stroke) };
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
          throw new APIError(
            `По дистанции есть результаты (${totalDocs}). Снимите галочку «Используется» вместо удаления.`,
            400,
            null,
            true,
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
      admin: {
        readOnly: true,
        description: "Заполняется автоматически, например «100 м в/с»",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "length",
          type: "number",
          label: "Длина, м",
          required: true,
          min: 1,
          admin: { placeholder: "100" },
        },
        {
          name: "stroke",
          type: "select",
          label: "Стиль",
          required: true,
          options: STROKE_OPTIONS,
        },
      ],
    },
    {
      name: "isActive",
      type: "checkbox",
      label: "Используется",
      defaultValue: true,
      admin: { position: "sidebar" },
    },
  ],
};
