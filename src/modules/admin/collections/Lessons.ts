import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { APIError, type CollectionConfig } from "payload";

import {
  dayKeyQueryRange,
  findAvailableSubscription,
  formatDay,
  lateMinutesFor,
  relId,
  toDayKey,
} from "../lib/crm";
import { lexicalHasContent } from "../lib/richText";

type Rel = number | string | { id: number | string } | null | undefined;

const uniqueIds = (values: Rel[] | null | undefined) =>
  Array.from(
    new Set(
      (values ?? [])
        .map((v) => relId(v))
        .filter((v): v is number | string => v !== null)
        .map(String),
    ),
  );

export const LessonsCollection: CollectionConfig = {
  slug: "lessons",
  labels: { singular: "Занятие", plural: "Занятия" },
  admin: {
    useAsTitle: "title",
    group: "CRM",
    defaultColumns: ["date", "group", "hasPlan", "attendees"],
    description:
      "Группа + дата. План тренировки можно написать заранее — ученики увидят его в кабинете. " +
      "Пришедших отметьте во вкладке «Посещаемость» или на ресепшене — у них спишется занятие с абонемента.",
  },
  defaultSort: "-date",
  hooks: {
    beforeChange: [
      async ({ data: incoming, originalDoc, req, operation }) => {
        const data = { ...(originalDoc ?? {}), ...incoming };

        const groupId = relId(data.group);
        const group = groupId
          ? await req.payload.findByID({
            collection: "groups",
            id: groupId,
            depth: 0,
            req,
          })
          : null;

        // Одно занятие на группу в день: план и отметки должны быть в одной записи
        if (groupId !== null && data.date) {
          const day = toDayKey(data.date);
          const { docs: sameGroup } = await req.payload.find({
            collection: "lessons",
            where: {
              group: { equals: groupId },
              date: dayKeyQueryRange(day, day),
              ...(originalDoc?.id ? { id: { not_equals: originalDoc.id } } : {}),
            },
            depth: 0,
            pagination: false,
            select: { date: true },
            req,
          });
          if (sameGroup.some((l) => toDayKey(l.date) === day)) {
            throw new APIError(
              `У группы «${group?.name ?? ""}» уже есть занятие на ${formatDay(
                data.date,
              )}. Откройте его в списке занятий.`,
              400,
              null,
              true,
            );
          }
        }

        const attendees = uniqueIds(data.attendees);

        // Кто уже был отмечен раньше (на них абонемент уже списан)
        const alreadyMarked = new Set<string>();
        if (operation === "update" && originalDoc?.id) {
          const { docs } = await req.payload.find({
            collection: "attendances",
            where: { lesson: { equals: originalDoc.id } },
            depth: 0,
            pagination: false,
            req,
          });
          docs.forEach((a) => alreadyMarked.add(String(relId(a.student))));
        }

        // Проверяем, что у новых отмеченных есть действующий абонемент
        const withoutSubscription: string[] = [];
        for (const studentId of attendees) {
          if (alreadyMarked.has(studentId)) continue;
          const sub = await findAvailableSubscription(req, studentId, data.date);
          if (!sub) {
            const student = await req.payload.findByID({
              collection: "students",
              id: studentId,
              depth: 0,
              req,
              context: { skipSubscriptionInfo: true },
            });
            withoutSubscription.push(student.fullName);
          }
        }

        if (withoutSubscription.length) {
          throw new APIError(
            `Нет действующего абонемента на ${formatDay(data.date)}: ${withoutSubscription.join(
              ", ",
            )}. Создайте абонемент или снимите отметку.`,
            400,
            null,
            true,
          );
        }

        return {
          ...incoming,
          title: `${group?.name ?? "—"} · ${formatDay(data.date)}`,
          hasPlan: lexicalHasContent(data.plan),
          ...(incoming.attendees !== undefined ? { attendees } : {}),
        };
      },
    ],
    afterChange: [
      async ({ doc, req, context }) => {
        const attendees = new Set(uniqueIds(doc.attendees));
        const groupId = relId(doc.group);

        // Отметка на ресепшене передаёт время прихода: { arrivals: { [studentId]: ISO } }
        const arrivals = (context?.arrivals ?? {}) as Record<string, string>;
        const schedule =
          Object.keys(arrivals).length && groupId !== null
            ? ((
              await req.payload.findByID({
                collection: "groups",
                id: groupId,
                depth: 0,
                req,
              })
            ).schedule ?? [])
            : [];
        const arrivalData = (studentId: string) =>
          arrivals[studentId]
            ? {
              arrivedAt: arrivals[studentId],
              lateMinutes: lateMinutesFor(schedule, arrivals[studentId]),
            }
            : {};

        const { docs: existing } = await req.payload.find({
          collection: "attendances",
          where: { lesson: { equals: doc.id } },
          depth: 0,
          pagination: false,
          req,
        });

        const existingStudents = new Set<string>();

        for (const attendance of existing) {
          const studentId = String(relId(attendance.student));

          if (!attendees.has(studentId) || existingStudents.has(studentId)) {
            // Ученика сняли с занятия (или дубль) — возвращаем занятие на абонемент
            await req.payload.delete({
              collection: "attendances",
              id: attendance.id,
              req,
            });
            continue;
          }

          existingStudents.add(studentId);

          const arrival = attendance.arrivedAt ? {} : arrivalData(studentId);
          if (
            toDayKey(attendance.date) !== toDayKey(doc.date) ||
            String(relId(attendance.group)) !== String(groupId) ||
            "arrivedAt" in arrival
          ) {
            await req.payload.update({
              collection: "attendances",
              id: attendance.id,
              data: { date: doc.date, group: groupId as number, ...arrival },
              depth: 0,
              req,
            });
          }
        }

        for (const studentId of attendees) {
          if (existingStudents.has(studentId)) continue;
          await req.payload.create({
            collection: "attendances",
            data: {
              lesson: doc.id,
              student: Number(studentId),
              group: groupId as number,
              date: doc.date,
              ...arrivalData(studentId),
            },
            depth: 0,
            req,
          });
        }

        return doc;
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // Удаляем отметки — занятия вернутся на абонементы
        await req.payload.delete({
          collection: "attendances",
          where: { lesson: { equals: id } },
          req,
        });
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
      type: "row",
      fields: [
        {
          name: "group",
          type: "relationship",
          label: "Группа",
          relationTo: "groups",
          required: true,
          index: true,
          filterOptions: { isActive: { equals: true } },
        },
        {
          name: "date",
          type: "date",
          label: "Дата",
          required: true,
          index: true,
          defaultValue: () => new Date().toISOString(),
          admin: {
            date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" },
          },
        },
      ],
    },
    {
      name: "hasPlan",
      type: "checkbox",
      label: "Есть план",
      defaultValue: false,
      index: true,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "notes",
      type: "textarea",
      label: "Заметки тренера",
      admin: {
        position: "sidebar",
        description: "Ученики их не видят",
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          label: "План тренировки",
          description: "Ученики группы увидят план в личном кабинете, нажав на этот день.",
          fields: [
            {
              name: "plan",
              type: "richText",
              label: "План",
              editor: lexicalEditor({
                features: ({ defaultFeatures }) =>
                  defaultFeatures.filter(
                    (f) => !["upload", "relationship", "blocks", "inlineBlocks"].includes(f.key),
                  ),
              }),
            },
            {
              name: "volume",
              type: "number",
              label: "Общий объём, м",
              min: 0,
              admin: { placeholder: "2400", width: "50%" },
            },
          ],
        },
        {
          label: "Посещаемость",
          fields: [
            {
              name: "attendees",
              type: "relationship",
              label: "Пришли",
              relationTo: "students",
              hasMany: true,
              admin: {
                description:
                  "Показываются ученики выбранной группы. У каждого отмеченного спишется одно занятие.",
              },
              filterOptions: ({ data }) => {
                const groupId = relId(data?.group);
                return groupId ? { groups: { in: [groupId] } } : false;
              },
              // Не валидируем по filterOptions: ученик мог позже уйти из группы,
              // а старое занятие должно сохраняться без ошибок.
              validate: () => true,
            },
            {
              name: "attendances",
              type: "join",
              label: "Списания с абонементов",
              collection: "attendances",
              on: "lesson",
              admin: { defaultColumns: ["student", "subscription"] },
            },
          ],
        },
      ],
    },
  ],
};
