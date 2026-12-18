import type { CollectionConfig } from "payload";

import { adminOnly, adminOnlyField, adminOrSelf, USER_ROLE_OPTIONS } from "../lib/access";

export const UsersCollection: CollectionConfig = {
  slug: "users",
  labels: { singular: "Тренер", plural: "Тренеры" },
  admin: {
    useAsTitle: "email",
    group: "Настройки",
    defaultColumns: ["email", "name", "role"],
  },
  auth: true,
  access: {
    // Сотрудник не может завести себе коллегу с полным доступом или удалить администратора
    create: adminOnly,
    update: adminOrSelf,
    delete: adminOnly,
  },
  fields: [
    {
      name: "name",
      type: "text",
      label: "Имя",
    },
    {
      name: "role",
      type: "select",
      label: "Права",
      options: USER_ROLE_OPTIONS,
      // Существующие пользователи получают полный доступ — поведение не меняется
      defaultValue: "admin",
      required: true,
      access: { create: adminOnlyField, update: adminOnlyField },
      admin: {
        position: "sidebar",
        description:
          "Сотрудник выдаёт абонементы (в т.ч. с «использовано раньше»), отмечает посещения, " +
          "вносит результаты, но не меняет сроки, заморозки, продления и бонусы.",
      },
    },
  ],
};
