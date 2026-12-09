import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { APIError, type CollectionConfig } from "payload";

export const AUDIENCE_OPTIONS = [
  { label: "Всем", value: "all" },
  { label: "Группам", value: "groups" },
  { label: "Ученикам", value: "students" },
];

/** Простой редактор без загрузок и связей — текст, списки, ссылки. */
export const simpleEditor = lexicalEditor({
  features: ({ defaultFeatures }) =>
    defaultFeatures.filter(
      (f) => !["upload", "relationship", "blocks", "inlineBlocks"].includes(f.key),
    ),
});

/**
 * Рассылка в кабинет: объявления и задания для всех, для групп или отдельных учеников.
 * Это не чат — ученик только читает.
 */
export const AnnouncementsCollection: CollectionConfig = {
  slug: "announcements",
  labels: { singular: "Объявление / задание", plural: "Объявления и задания" },
  admin: {
    useAsTitle: "title",
    group: "CRM",
    defaultColumns: ["title", "kind", "audience", "publishAt", "until"],
    description:
      "Появляются в личном кабинете у выбранных учеников. Задание с дисциплиной " +
      "засчитывается автоматически, когда у ученика появится результат в ней.",
  },
  defaultSort: "-publishAt",
  hooks: {
    beforeChange: [
      ({ data: incoming, originalDoc }) => {
        const data = { ...(originalDoc ?? {}), ...incoming };
        if (data.audience === "groups" && !data.groups?.length) {
          throw new APIError("Выберите хотя бы одну группу", 400, null, true);
        }
        if (data.audience === "students" && !data.students?.length) {
          throw new APIError("Выберите хотя бы одного ученика", 400, null, true);
        }
        return incoming;
      },
    ],
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "kind",
          type: "select",
          label: "Тип",
          required: true,
          defaultValue: "news",
          options: [
            { label: "📢 Объявление", value: "news" },
            { label: "🎯 Задание", value: "task" },
          ],
        },
        { name: "title", type: "text", label: "Заголовок", required: true },
      ],
    },
    { name: "body", type: "richText", label: "Текст", editor: simpleEditor },
    {
      name: "distance",
      type: "relationship",
      label: "Дисциплина задания",
      relationTo: "distances",
      filterOptions: { isActive: { equals: true } },
      admin: {
        condition: (data) => data?.kind === "task",
        description:
          "Необязательно. Задание отметится выполненным, когда у ученика появится результат " +
          "в этой дисциплине с даты публикации.",
      },
    },
    {
      name: "audience",
      type: "select",
      label: "Кому",
      required: true,
      defaultValue: "all",
      options: AUDIENCE_OPTIONS,
      admin: { position: "sidebar" },
    },
    {
      name: "groups",
      type: "relationship",
      label: "Группы",
      relationTo: "groups",
      hasMany: true,
      admin: { position: "sidebar", condition: (data) => data?.audience === "groups" },
    },
    {
      name: "students",
      type: "relationship",
      label: "Ученики",
      relationTo: "students",
      hasMany: true,
      admin: { position: "sidebar", condition: (data) => data?.audience === "students" },
    },
    {
      name: "publishAt",
      type: "date",
      label: "Показывать с",
      required: true,
      index: true,
      defaultValue: () => new Date().toISOString(),
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
      },
    },
    {
      name: "until",
      type: "date",
      label: "Показывать до / срок",
      index: true,
      admin: {
        position: "sidebar",
        description: "Включительно. Пусто — пока не удалите.",
        date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
      },
    },
  ],
};
