import type { CollectionConfig } from "payload";

import { DEFAULT_GRACE_DAYS } from "../lib/crm";

export const SubscriptionPlansCollection: CollectionConfig = {
  slug: "subscription-plans",
  labels: { singular: "Тип абонемента", plural: "Типы абонементов" },
  admin: {
    useAsTitle: "name",
    group: "Настройки",
    defaultColumns: ["name", "sessionsCount", "durationDays", "graceDays", "isActive"],
  },
  fields: [
    {
      name: "name",
      type: "text",
      label: "Название",
      required: true,
      admin: { placeholder: "8 занятий / месяц" },
    },
    {
      type: "row",
      fields: [
        {
          name: "sessionsCount",
          type: "number",
          label: "Количество занятий",
          required: true,
          min: 1,
        },
        {
          name: "durationDays",
          type: "number",
          label: "Срок действия (дней)",
          required: true,
          min: 1,
          defaultValue: 30,
        },
        {
          name: "graceDays",
          type: "number",
          label: "Заморозка после окончания, дней",
          required: true,
          min: 0,
          defaultValue: DEFAULT_GRACE_DAYS,
          admin: {
            description:
              "Не отходил все занятия за срок — абонемент сам продлевается на столько дней " +
              "(в кабинете — «Заморозка», срочно доходить). 0 — без заморозки.",
          },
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
