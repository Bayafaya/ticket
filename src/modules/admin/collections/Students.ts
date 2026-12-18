import type { CollectionConfig } from "payload";

import { generateAccessToken, isValidAccessToken } from "../lib/accessToken";
import { formatDay, getSubscriptionStatus, lastUsableDay, toDayKey } from "../lib/crm";
import { SPORT_RANK_OPTIONS } from "../lib/game";
import { WA_GENDER_OPTIONS } from "../lib/waPoints";
import { recomputeWaPoints } from "../lib/waPointsData";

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
      "rulesSignedAt",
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
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        // Очки World Aquatics зависят от пола (таблицы мужчин и женщин разные)
        if (operation === "update" && (previousDoc?.gender ?? null) !== (doc.gender ?? null)) {
          await recomputeWaPoints(req, { where: { student: { equals: doc.id } } });
        }
        return doc;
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
            // С какого спишется следующее занятие: действующий или в заморозке, кончается раньше
            const usable = docs.find((s) =>
              ["active", "grace"].includes(getSubscriptionStatus(s, today)),
            );
            if (usable) {
              const left = (usable.sessionsTotal ?? 0) - (usable.sessionsUsed ?? 0);
              return getSubscriptionStatus(usable, today) === "grace"
                ? `Заморозка: осталось ${left} из ${usable.sessionsTotal}, доходить до ${formatDay(
                  `${lastUsableDay(usable)}T12:00:00Z`,
                )}`
                : `Осталось ${left} из ${usable.sessionsTotal}, до ${formatDay(
                  usable.endDate as string,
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
      admin: {
        position: "sidebar",
        description: "Ушедшие ученики не показываются в рейтинге",
      },
    },
    {
      name: "photo",
      type: "upload",
      label: "Фото",
      relationTo: "media",
      admin: {
        position: "sidebar",
        description: "Аватар в личном кабинете. Видит только сам ученик.",
      },
    },
    {
      name: "rulesSignedAt",
      type: "date",
      label: "Правила подписаны",
      admin: {
        position: "sidebar",
        description: "Когда ученик/родитель расписался в правилах. Пусто — ещё не подписаны.",
        date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
      },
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
                {
                  name: "gender",
                  type: "select",
                  label: "Пол",
                  options: WA_GENDER_OPTIONS,
                  admin: {
                    description: "Нужен для очков World Aquatics (у мужчин и женщин разные таблицы)",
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
              type: "row",
              fields: [
                {
                  name: "sportRank",
                  type: "select",
                  label: "Разряд",
                  options: SPORT_RANK_OPTIONS,
                },
                {
                  name: "ratingName",
                  type: "text",
                  label: "Имя в рейтинге",
                  admin: {
                    placeholder: "Алим К.",
                    description:
                      "Как ученика видят другие в рейтинге. Пусто — первые два слова из ФИО.",
                  },
                },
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
              admin: { defaultColumns: ["date", "group", "arrivedAt", "lateMinutes", "subscription"] },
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
                defaultColumns: ["date", "distance", "valueText", "pool", "waPoints", "kind", "change"],
              },
            },
          ],
        },
      ],
    },
  ],
};
