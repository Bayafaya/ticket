import type { CollectionConfig } from "payload";

export const UsersCollection: CollectionConfig = {
  slug: "users",
  labels: { singular: "Тренер", plural: "Тренеры" },
  admin: {
    useAsTitle: "email",
    group: "Настройки",
  },
  auth: true,
  fields: [
    {
      name: "name",
      type: "text",
      label: "Имя",
    },
  ],
};
