import type { CollectionConfig } from "payload";

export const SubscriptionPlansCollection: CollectionConfig = {
  slug: "subscription-plans",
  labels: { singular: "Тип абонемента", plural: "Типы абонементов" },
  admin: {
    useAsTitle: "name",
    group: "Настройки",
    defaultColumns: ["name", "sessionsCount", "durationDays", "isActive"],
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
