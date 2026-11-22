import { APIError, type CollectionConfig } from "payload";

import { formatDay, relId } from "../lib/crm";
import {
  formatSwimDiff,
  formatSwimTime,
  parseSwimTime,
  POOL_OPTIONS,
  RESULT_KIND_OPTIONS,
} from "../lib/swim";

export const ResultsCollection: CollectionConfig = {
  slug: "results",
  labels: { singular: "Результат", plural: "Результаты" },
  admin: {
    useAsTitle: "title",
    group: "CRM",
    defaultColumns: ["date", "student", "distance", "time", "pool", "change"],
    description:
      "Время ученика на дистанции. Динамика по каждой дистанции — в карточке ученика, вкладка «Результаты».",
  },
  defaultSort: "-date",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req }) => {
        const data = { ...(originalDoc ?? {}), ...incoming };

        const timeMs = parseSwimTime(data.time);
        if (!timeMs) {
          throw new APIError(
            "Неверный формат времени. Примеры: 32.15, 1:05.32, 16:30.50",
            400,
            null,
            true,
          );
        }

        const studentId = relId(data.student);
        const distanceId = relId(data.distance);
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
          distanceId
            ? req.payload.findByID({
              collection: "distances",
              id: distanceId,
              depth: 0,
              req,
            })
            : null,
        ]);

        const time = formatSwimTime(timeMs);
        return {
          ...incoming,
          time,
          timeMs,
          title: `${student?.fullName ?? "—"} · ${distance?.name ?? "—"} · ${time} · ${formatDay(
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
          label: "Дистанция",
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
          name: "time",
          type: "text",
          label: "Время",
          required: true,
          admin: {
            placeholder: "1:05.32",
            description: "мин:сек.сотые или сек.сотые",
          },
          validate: (value: string | null | undefined) =>
            parseSwimTime(value) ? true : "Пример: 32.15 или 1:05.32",
        },
        {
          name: "pool",
          type: "select",
          label: "Бассейн",
          options: POOL_OPTIONS,
          defaultValue: "25",
          required: true,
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
      name: "timeMs",
      type: "number",
      label: "Время, мс",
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
            if (!data?.id || !data.timeMs || !data.date) return null;

            // Предыдущий результат того же ученика на той же дистанции в том же бассейне
            const { docs } = await req.payload.find({
              collection: "results",
              where: {
                and: [
                  { student: { equals: relId(data.student) } },
                  { distance: { equals: relId(data.distance) } },
                  { pool: { equals: data.pool } },
                  { id: { not_equals: data.id } },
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
            if (!prev?.timeMs) return "Первый результат";
            const diff = data.timeMs - prev.timeMs;
            const word = diff < 0 ? "лучше" : diff > 0 ? "хуже" : "так же";
            return `${formatSwimDiff(diff)} (${word})`;
          },
        ],
      },
    },
    {
      name: "notes",
      type: "textarea",
      label: "Заметки",
    },
  ],
};
