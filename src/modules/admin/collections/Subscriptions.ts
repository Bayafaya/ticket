import { APIError, type CollectionConfig } from "payload";

import { adminOnlyField } from "../lib/access";
import {
  ADJUSTMENT_KIND_OPTIONS,
  addDays,
  adjustmentTotals,
  countSubscriptionAttendances,
  DEFAULT_GRACE_DAYS,
  formatDay,
  getSubscriptionStatus,
  lastUsableDay,
  relId,
  SUBSCRIPTION_STATUS_LABELS,
} from "../lib/crm";

/** Подпись для полей, которые меняет только администратор. */
const ADMIN_ONLY_NOTE = "Менять может только администратор.";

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
      "Занятия списываются автоматически, когда ученик отмечен на занятии. " +
      "Если за срок ученик не отходил все занятия, начинается заморозка: остаток можно доходить " +
      "ещё несколько дней (по умолчанию 10), потом абонемент сгорает.",
  },
  defaultSort: "-startDate",
  hooks: {
    beforeChange: [
      async ({ data: incoming, operation, originalDoc, req }) => {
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
        // Заморозку после окончания фиксируем при выдаче: изменение типа абонемента
        // не меняет уже выданные. У старых абонементов пусто — действует значение по умолчанию.
        if (operation === "create" && (data.graceDays === null || data.graceDays === undefined)) {
          data.graceDays = plan?.graceDays ?? DEFAULT_GRACE_DAYS;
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

        // «Использовано раньше» — занятия, отхоженные до ввода абонемента в программу.
        // Использовано = посещения по журналу + это число (см. recountSubscription).
        const usedBefore = data.sessionsUsedBefore ?? 0;
        if (usedBefore < 0) {
          throw new APIError("«Использовано раньше» не может быть меньше нуля", 400, null, true);
        }
        if (usedBefore > data.sessionsTotal) {
          throw new APIError(
            `«Использовано раньше» (${usedBefore}) больше, чем всего занятий (${data.sessionsTotal})`,
            400,
            null,
            true,
          );
        }
        let used = data.sessionsUsed ?? 0;
        if (operation === "create") {
          used = usedBefore;
        } else if (usedBefore !== (originalDoc?.sessionsUsedBefore ?? 0)) {
          used = (await countSubscriptionAttendances(req, originalDoc.id)) + usedBefore;
        }

        if (data.sessionsTotal < used) {
          throw new APIError(
            `По абонементу уже использовано ${used} занятий — нельзя поставить меньше`,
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
          sessionsUsed: used,
          endDate: data.endDate,
          graceDays: data.graceDays,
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
          access: { update: adminOnlyField },
          admin: {
            date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
          },
        },
        {
          name: "graceDays",
          type: "number",
          label: "Заморозка после окончания, дней",
          min: 0,
          access: { create: adminOnlyField, update: adminOnlyField },
          admin: {
            description:
              "Если занятия не отхожены до окончания — сколько дней ещё можно их доходить. " +
              `Пусто — из типа абонемента (по умолчанию ${DEFAULT_GRACE_DAYS}). ${ADMIN_ONLY_NOTE}`,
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
          access: { update: adminOnlyField },
        },
        {
          name: "sessionsUsedBefore",
          type: "number",
          label: "Использовано раньше",
          min: 0,
          defaultValue: 0,
          access: { update: adminOnlyField },
          admin: {
            description:
              "Для абонемента, купленного до начала учёта в программе: сколько занятий уже " +
              "отходил (было 3 из 12 — пишите 3). Новые отметки прибавятся к этому числу.",
          },
        },
        {
          name: "sessionsUsed",
          type: "number",
          label: "Использовано",
          defaultValue: 0,
          admin: {
            readOnly: true,
            description: "Посещения по отметкам + «использовано раньше»",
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
                  graceDays: siblingData.graceDays,
                })
              ]
              : null,
        ],
      },
    },
    {
      name: "usableUntil",
      type: "text",
      label: "Можно ходить до",
      virtual: true,
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Окончание + заморозка после окончания",
      },
      hooks: {
        afterRead: [
          ({ siblingData }) => {
            const last = lastUsableDay(siblingData);
            return last ? formatDay(`${last}T12:00:00Z`) : null;
          },
        ],
      },
    },
    {
      name: "adjustments",
      type: "array",
      label: "Заморозки, продления, бонусы",
      labels: { singular: "Изменение", plural: "Изменения" },
      access: { create: adminOnlyField, update: adminOnlyField },
      admin: {
        description:
          "Заморозка и продление сдвигают дату окончания на указанное число дней, " +
          "бонус добавляет занятия. Во время заморозки пропуски не считаются (для наград). " +
          ADMIN_ONLY_NOTE,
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
