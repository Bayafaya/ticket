import { APIError, type CollectionConfig } from "payload";

import { WEEKDAY_OPTIONS } from "../lib/crm";

export const GroupsCollection: CollectionConfig = {
  slug: "groups",
  labels: { singular: "Группа", plural: "Группы" },
  admin: {
    useAsTitle: "name",
    group: "CRM",
    defaultColumns: ["name", "isActive", "updatedAt"],
  },
  hooks: {
    beforeDelete: [
      async ({ id, req }) => {
        const { totalDocs } = await req.payload.count({
          collection: "lessons",
          where: { group: { equals: id } },
          req,
        });
        if (totalDocs > 0) {
          throw new APIError(
            `У группы есть занятия (${totalDocs}). Снимите галочку «Активна» вместо удаления.`,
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
      required: true,
    },
    {
      name: "schedule",
      type: "array",
      label: "Расписание",
      labels: { singular: "Занятие", plural: "Занятия" },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "weekday",
              type: "select",
              label: "День недели",
              options: WEEKDAY_OPTIONS.map(({ label, value }) => ({ label, value })),
              required: true,
            },
            {
              name: "time",
              type: "text",
              label: "Время",
              required: true,
              admin: { placeholder: "18:00" },
              validate: (value: string | null | undefined) =>
                !value || /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
                  ? true
                  : "Формат времени: ЧЧ:ММ",
            },
          ],
        },
      ],
    },
    {
      name: "notes",
      type: "textarea",
      label: "Заметки",
    },
    {
      name: "isActive",
      type: "checkbox",
      label: "Активна",
      defaultValue: true,
      admin: { position: "sidebar" },
    },
    {
      name: "students",
      type: "join",
      label: "Ученики",
      collection: "students",
      on: "groups",
      admin: { defaultColumns: ["fullName", "phone", "isActive"] },
    },
    {
      name: "lessons",
      type: "join",
      label: "Занятия",
      collection: "lessons",
      on: "group",
      defaultSort: "-date",
      admin: { defaultColumns: ["date", "updatedAt"] },
    },
  ],
};
