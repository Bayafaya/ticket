import type { CollectionConfig } from "payload";

import { generateAccessToken, isValidAccessToken } from "../lib/accessToken";
import { formatDay, getSubscriptionStatus, toDayKey } from "../lib/crm";

export const StudentsCollection: CollectionConfig = {
  slug: "students",
  labels: { singular: "Ученик", plural: "Ученики" },
  admin: {
    useAsTitle: "fullName",
    group: "CRM",
    defaultColumns: [
      "fullName",
      "phone",
      "groups",
      "currentSubscription",
      "isActive",
    ],
    listSearchableFields: ["fullName", "phone", "parentName", "parentPhone"],
  },
  defaultSort: "fullName",
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        // У каждого ученика должна быть личная ссылка на кабинет
        const token = data.accessToken ?? originalDoc?.accessToken;
        if (!isValidAccessToken(token)) {
          data.accessToken = generateAccessToken();
        }
        return data;
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // Сначала посещения (пересчитают абонементы), затем абонементы и результаты
        await req.payload.delete({
          collection: "attendances",
          where: { student: { equals: id } },
          req,
        });
        await req.payload.delete({
          collection: "subscriptions",
          where: { student: { equals: id } },
          req,
        });
        await req.payload.delete({
          collection: "results",
          where: { student: { equals: id } },
          req,
        });
      },
    ],
  },
  fields: [
    {
      name: "currentSubscription",
      type: "text",
      label: "Текущий абонемент",
      virtual: true,
      admin: { readOnly: true, position: "sidebar" },
      hooks: {
        afterRead: [
          async ({ data, req, context }) => {
            if (context?.skipSubscriptionInfo || !data?.id) return null;

            const { docs } = await req.payload.find({
              collection: "subscriptions",
              where: { student: { equals: data.id } },
              sort: "endDate",
              depth: 0,
              pagination: false,
              req,
            });

            const today = toDayKey(new Date());
            const active = docs.find(
              (s) => getSubscriptionStatus(s, today) === "active",
            );
            if (active) {
              const left = (active.sessionsTotal ?? 0) - (active.sessionsUsed ?? 0);
              return `Осталось ${left} из ${active.sessionsTotal}, до ${formatDay(
                active.endDate as string,
              )}`;
            }

            const upcoming = docs.find(
              (s) => getSubscriptionStatus(s, today) === "upcoming",
            );
            if (upcoming) return `С ${formatDay(upcoming.startDate)}`;

            return "Нет активного";
          },
        ],
      },
    },
    {
      name: "isActive",
      type: "checkbox",
      label: "Занимается",
      defaultValue: true,
      admin: { position: "sidebar" },
    },
    {
      // Секрет личной ссылки /s/<token>. Не unique: добавление unique-ограничения
      // на таблицу с данными заставляет Drizzle push предлагать TRUNCATE.
      name: "accessToken",
      type: "text",
      label: "Ссылка для ученика",
      index: true,
      access: { read: ({ req }) => Boolean(req.user) },
      validate: (value: string | null | undefined) =>
        !value || isValidAccessToken(value) ? true : "Некорректный токен",
      admin: {
        position: "sidebar",
        components: {
          Field: "/components/StudentAccessLink#StudentAccessLink",
        },
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          label: "Основное",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "fullName",
                  type: "text",
                  label: "ФИО",
                  required: true,
                },
                {
                  name: "birthDate",
                  type: "date",
                  label: "Дата рождения",
                  admin: {
                    date: {
                      pickerAppearance: "dayOnly",
                      displayFormat: "dd.MM.yyyy",
                    },
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                { name: "phone", type: "text", label: "Телефон" },
                { name: "parentName", type: "text", label: "Родитель" },
                { name: "parentPhone", type: "text", label: "Телефон родителя" },
              ],
            },
            {
              name: "groups",
              type: "relationship",
              label: "Группы",
              relationTo: "groups",
              hasMany: true,
            },
            {
              name: "notes",
              type: "textarea",
              label: "Заметки",
            },
          ],
        },
        {
          label: "Абонементы и посещения",
          fields: [
            {
              name: "subscriptions",
              type: "join",
              label: "Абонементы",
              collection: "subscriptions",
              on: "student",
              defaultSort: "-startDate",
              admin: {
                defaultColumns: [
                  "startDate",
                  "endDate",
                  "sessionsTotal",
                  "sessionsUsed",
                  "status",
                ],
              },
            },
            {
              name: "attendances",
              type: "join",
              label: "Посещения",
              collection: "attendances",
              on: "student",
              defaultSort: "-date",
              admin: { defaultColumns: ["date", "group", "subscription"] },
            },
          ],
        },
        {
          label: "Результаты",
          fields: [
            {
              name: "progress",
              type: "ui",
              admin: {
                components: {
                  Field: "/components/StudentProgress#StudentProgress",
                },
              },
            },
            {
              name: "results",
              type: "join",
              label: "Все результаты",
              collection: "results",
              on: "student",
              defaultSort: "-date",
              admin: {
                defaultColumns: ["date", "distance", "time", "pool", "kind", "change"],
              },
            },
          ],
        },
      ],
    },
  ],
};
