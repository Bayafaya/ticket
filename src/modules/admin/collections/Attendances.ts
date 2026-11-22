import { APIError, type CollectionConfig } from "payload";

import {
  findAvailableSubscription,
  formatDay,
  recountSubscription,
  relId,
} from "../lib/crm";

/**
 * Журнал посещений. Записи создаются и удаляются автоматически
 * при сохранении занятия (коллекция "lessons"), вручную не редактируются.
 */
export const AttendancesCollection: CollectionConfig = {
  slug: "attendances",
  labels: { singular: "Посещение", plural: "Посещения" },
  admin: {
    group: "CRM",
    defaultColumns: ["date", "student", "group", "subscription"],
    description:
      "Журнал заполняется автоматически при отметке учеников на занятии.",
  },
  defaultSort: "-date",
  access: {
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation !== "create" || data.subscription) return data;

        const studentId = relId(data.student);
        if (studentId === null) return data;

        const sub = await findAvailableSubscription(req, studentId, data.date);
        if (!sub) {
          throw new APIError(
            `У ученика нет действующего абонемента на ${formatDay(data.date)}`,
            400,
            null,
            true,
          );
        }
        data.subscription = sub.id;
        return data;
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        const current = relId(doc.subscription);
        const previous = relId(previousDoc?.subscription);
        await recountSubscription(req, current);
        if (previous !== null && String(previous) !== String(current)) {
          await recountSubscription(req, previous);
        }
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await recountSubscription(req, relId(doc.subscription));
      },
    ],
  },
  fields: [
    {
      name: "date",
      type: "date",
      label: "Дата",
      required: true,
      index: true,
      admin: {
        date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
      },
    },
    {
      name: "student",
      type: "relationship",
      label: "Ученик",
      relationTo: "students",
      required: true,
      index: true,
    },
    {
      name: "group",
      type: "relationship",
      label: "Группа",
      relationTo: "groups",
    },
    {
      name: "lesson",
      type: "relationship",
      label: "Занятие",
      relationTo: "lessons",
      index: true,
    },
    {
      name: "subscription",
      type: "relationship",
      label: "Абонемент",
      relationTo: "subscriptions",
      index: true,
    },
  ],
};
