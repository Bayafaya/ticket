import { APIError, type CollectionConfig } from "payload";

import {
  ADJUSTMENT_KIND_OPTIONS,
  addDays,
  adjustmentTotals,
  formatDay,
  getSubscriptionStatus,
  relId,
  SUBSCRIPTION_STATUS_LABELS,
} from "../lib/crm";

export const SubscriptionsCollection: CollectionConfig = {
  slug: "subscriptions",
  labels: { singular: "Абонемент", plural: "Абонементы" },
  admin: {
    useAsTitle: "title",
    group: "CRM",
    defaultColumns: [
      "student",
      "startDate",
      "endDate",
      "sessionsTotal",
      "sessionsLeft",
      "status",
    ],
    description:
      "Занятия списываются автоматически, когда ученик отмечен на занятии.",
  },
  defaultSort: "-startDate",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req }) => {
        // При update приходят только изменённые поля — работаем с полной версией
        const data = { ...(originalDoc ?? {}), ...incoming };
        const planId = relId(data.plan);
        const plan = planId
          ? await req.payload.findByID({
            collection: "subscription-plans",
            id: planId,
            depth: 0,
            req,
          })
          : null;

        // Если не заполнено вручную — берём значения из типа абонемента
        if (!data.sessionsTotal && plan) {
          data.sessionsTotal = plan.sessionsCount;
        }
        if (!data.endDate && plan && data.startDate) {
          data.endDate = addDays(
            data.startDate,
            plan.durationDays - 1,
          ).toISOString();
        }

        if (!data.sessionsTotal) {
          throw new APIError(
            "Укажите количество занятий или выберите тип абонемента",
            400,
            null,
            true,
          );
        }
        if (!data.endDate) {
          throw new APIError(
            "Укажите дату окончания или выберите тип абонемента",
            400,
            null,
            true,
          );
        }

        // Заморозки/продления сдвигают дату окончания, бонусы добавляют занятия.
        // В endDate и sessionsTotal всегда хранится итог с учётом всех строк,
        // поэтому применяем только разницу между старым и новым списком.
        if (incoming.adjustments !== undefined) {
          for (const a of incoming.adjustments ?? []) {
            const amount = a.kind === "bonus" ? a.sessions : a.days;
            if (!a.date || !amount || amount < 1) {
              throw new APIError(
                "В строке заморозки/продления/бонуса укажите дату и количество (≥ 1)",
                400,
                null,
                true,
              );
            }
          }
          const before = adjustmentTotals(originalDoc?.adjustments);
          const after = adjustmentTotals(incoming.adjustments);
          if (after.days !== before.days) {
            data.endDate = addDays(data.endDate, after.days - before.days).toISOString();
          }
          data.sessionsTotal += after.sessions - before.sessions;
        }
        if (new Date(data.endDate) < new Date(data.startDate)) {
          throw new APIError(
            "Дата окончания раньше даты начала",
            400,
            null,
            true,
          );
        }

        const used = data.sessionsUsed ?? 0;
        if (data.sessionsTotal < used) {
          throw new APIError(
            `По абонементу уже отмечено ${used} занятий — нельзя поставить меньше`,
            400,
            null,
            true,
          );
        }

        const studentId = relId(data.student);
        const student = studentId
          ? await req.payload.findByID({
            collection: "students",
            id: studentId,
            depth: 0,
            req,
            context: { skipSubscriptionInfo: true },
          })
          : null;

        data.title = `${student?.fullName ?? "—"} · ${data.sessionsTotal} зан. · ${formatDay(
          data.startDate,
        )}–${formatDay(data.endDate)}`;

        return {
          ...incoming,
          sessionsTotal: data.sessionsTotal,
          endDate: data.endDate,
          title: data.title,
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
      name: "student",
      type: "relationship",
      label: "Ученик",
      relationTo: "students",
      required: true,
      index: true,
    },
    {
      name: "plan",
      type: "relationship",
      label: "Тип абонемента",
      relationTo: "subscription-plans",
      filterOptions: { isActive: { equals: true } },
      admin: {
        description:
          "Если выбран — количество занятий и дата окончания заполнятся сами (если оставить их пустыми).",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "startDate",
          type: "date",
          label: "Начало",
          required: true,
          defaultValue: () => new Date().toISOString(),
          admin: {
            date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
          },
        },
        {
          name: "endDate",
          type: "date",
          label: "Окончание (включительно)",
          admin: {
            date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
          },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "sessionsTotal",
          type: "number",
          label: "Всего занятий",
          min: 1,
        },
        {
          name: "sessionsUsed",
          type: "number",
          label: "Использовано",
          defaultValue: 0,
          admin: {
            readOnly: true,
            description: "Считается по отметкам посещений",
          },
        },
        {
          name: "sessionsLeft",
          type: "number",
          label: "Осталось",
          virtual: true,
          admin: { readOnly: true },
          hooks: {
            afterRead: [
              ({ siblingData }) =>
                Math.max(
                  (siblingData.sessionsTotal ?? 0) -
                    (siblingData.sessionsUsed ?? 0),
                  0,
                ),
            ],
          },
        },
      ],
    },
    {
      name: "status",
      type: "text",
      label: "Статус",
      virtual: true,
      admin: { readOnly: true, position: "sidebar" },
      hooks: {
        afterRead: [
          ({ siblingData }) =>
            siblingData.startDate
              ? SUBSCRIPTION_STATUS_LABELS[
                getSubscriptionStatus({
                  startDate: siblingData.startDate,
                  endDate: siblingData.endDate,
                  sessionsTotal: siblingData.sessionsTotal,
                  sessionsUsed: siblingData.sessionsUsed,
                })
              ]
              : null,
        ],
      },
    },
    {
      name: "adjustments",
      type: "array",
      label: "Заморозки, продления, бонусы",
      labels: { singular: "Изменение", plural: "Изменения" },
      admin: {
        description:
          "Заморозка и продление сдвигают дату окончания на указанное число дней, " +
          "бонус добавляет занятия. Во время заморозки пропуски не считаются (для наград).",
        initCollapsed: false,
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "kind",
              type: "select",
              label: "Что",
              options: ADJUSTMENT_KIND_OPTIONS,
              defaultValue: "freeze",
              required: true,
            },
            {
              name: "date",
              type: "date",
              label: "С даты",
              required: true,
              defaultValue: () => new Date().toISOString(),
              admin: {
                date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
              },
            },
            {
              name: "days",
              type: "number",
              label: "Дней",
              min: 1,
              admin: { condition: (_, sibling) => sibling?.kind !== "bonus" },
            },
            {
              name: "sessions",
              type: "number",
              label: "Занятий",
              min: 1,
              admin: { condition: (_, sibling) => sibling?.kind === "bonus" },
            },
          ],
        },
        { name: "note", type: "text", label: "Причина" },
      ],
    },
    {
      name: "notes",
      type: "textarea",
      label: "Заметки",
    },
    {
      name: "attendances",
      type: "join",
      label: "Посещения по абонементу",
      collection: "attendances",
      on: "subscription",
      defaultSort: "-date",
      admin: { defaultColumns: ["date", "group"] },
    },
  ],
};
