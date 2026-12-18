import { APIError, type Field, type GlobalConfig } from "payload";

import { adminOnly } from "../lib/access";
import { formatDay, toDayKey } from "../lib/crm";
import { formatSwimTime, parseSwimTime } from "../lib/swim";
import {
  BUILTIN_WA_TABLES,
  formatHundredths,
  WA_COURSE_OPTIONS,
  WA_EVENTS,
  WA_GENDER_TABLE,
  type WaEvent,
  type WaGender,
} from "../lib/waPoints";
import { parseWaTableRows, recomputeWaPoints, type WaTableRow } from "../lib/waPointsData";

const isShortOnly = (e: WaEvent) => "shortOnly" in e && e.shortOnly;

const timeField = (e: WaEvent): Field => ({
  name: e.key,
  type: "text",
  label: e.label,
  admin: {
    placeholder: "1:05.32",
    // 100 м к/п — только на короткой воде
    ...(isShortOnly(e) ? { condition: (_: unknown, sibling: WaTableRow) => sibling?.course === "25" } : {}),
  },
  validate: (value: string | null | undefined, { siblingData }: { siblingData: WaTableRow }) => {
    if (isShortOnly(e) && siblingData?.course !== "25") return true;
    if (!value?.trim()) return "Укажите время";
    return parseSwimTime(value) ? true : "Формат: 22.83 или 1:49.36";
  },
});

const strokeRow = (stroke: string): Field => ({
  type: "row",
  fields: WA_EVENTS.filter((e) => e.stroke === stroke).map(timeField),
});

/** Встроенные таблицы как строки массива — показываются, пока тренер не сохранил свои. */
const builtinRows = () =>
  BUILTIN_WA_TABLES.map((t) => ({
    id: `builtin-${t.course}-${t.gender}-${t.validFrom}`,
    course: t.course,
    gender: t.gender,
    validFrom: `${t.validFrom}T12:00:00.000Z`,
    ...Object.fromEntries(
      Object.entries(t.times).map(([key, cs]) => [key, formatHundredths(cs as number)]),
    ),
  }));

const tableName = (row: WaTableRow) =>
  `${row.course} м, ${WA_GENDER_TABLE[row.gender as WaGender] ?? row.gender}, с ${
    row.validFrom ? formatDay(row.validFrom) : "?"
  }`;

/**
 * «Очки World Aquatics»: таблицы базовых времён (1000 очков) и калькулятор.
 * Очки результатов хранятся в `results.waPoints` и пересчитываются после сохранения.
 */
export const WaPointsGlobal: GlobalConfig = {
  slug: "wa-points",
  label: "Очки World Aquatics",
  admin: {
    group: "Настройки",
    description:
      "Очки World Aquatics (бывшие очки FINA) считаются у каждого результата сами: 1000 очков — " +
      "базовое время (мировой рекорд), медленнее — меньше. Нужны пол ученика, бассейн 25 или 50 м и " +
      "официальная дистанция (50–1500 в/с, 50–200 на спине, брасс, баттерфляй, 100–400 к/п).",
  },
  access: { update: adminOnly },
  hooks: {
    afterRead: [
      // Пока таблицы не сохраняли — показываем встроенные (официальные на 2026 год)
      ({ doc }) => (doc?.tables?.length ? doc : { ...doc, tables: builtinRows() }),
    ],
    beforeChange: [
      ({ data }) => {
        const rows = (data.tables ?? []) as WaTableRow[];
        const seen = new Set<string>();
        for (const row of rows) {
          const key = `${row.course}-${row.gender}-${row.validFrom ? toDayKey(row.validFrom) : ""}`;
          if (seen.has(key)) {
            throw new APIError(`Две таблицы «${tableName(row)}» — оставьте одну`, 400, null, true);
          }
          seen.add(key);
        }
        // Нормализуем времена: "1:49.4" → "1:49.40". Хук идёт до проверки полей — неразобранное
        // оставляем как есть, чтобы тренер увидел «Формат: …», а не «Укажите время».
        data.tables = rows.map((row) => {
          const next = { ...row };
          for (const e of WA_EVENTS) {
            const raw = row[e.key];
            const ms = parseSwimTime(typeof raw === "string" ? raw : null);
            if (ms) next[e.key] = formatSwimTime(ms);
            else if (isShortOnly(e) && row.course !== "25") next[e.key] = null;
          }
          return next;
        });
        return data;
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        // Новые таблицы → очки всех результатов по ним (обновятся только изменившиеся)
        const tables = parseWaTableRows(doc.tables as WaTableRow[]);
        req.context.waTables = undefined;
        await recomputeWaPoints(req, { tables: tables.length ? tables : BUILTIN_WA_TABLES });
        return doc;
      },
    ],
  },
  fields: [
    {
      name: "calculator",
      type: "ui",
      admin: {
        components: { Field: "/components/WaCalculatorField#WaCalculatorField" },
      },
    },
    {
      name: "tables",
      type: "array",
      label: "Таблицы базовых времён",
      // singular — в винительном: кнопка «Добавить таблицу»
      labels: { singular: "таблицу", plural: "Таблицы" },
      admin: {
        initCollapsed: true,
        components: { RowLabel: "/components/WaTableRowLabel#WaTableRowLabel" },
        description:
          "Раз в год World Aquatics выпускает новые таблицы (worldaquatics.com → Swimming → Points): " +
          "для 25 м — с 1 сентября, для 50 м — с 1 января. Чтобы добавить новую: у последней таблицы " +
          "того же бассейна и пола нажмите «⋯ → Дублировать», поставьте новую дату «Действует с» и " +
          "исправьте изменившиеся времена — строка «1000» в PDF (или документ Base Times). Старые " +
          "таблицы не удаляйте: результат считается по таблице, которая действовала в день заплыва.",
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "course",
              type: "select",
              label: "Бассейн",
              required: true,
              options: WA_COURSE_OPTIONS,
            },
            {
              name: "gender",
              type: "select",
              label: "Пол",
              required: true,
              options: [
                { label: "Мужчины", value: "male" },
                { label: "Женщины", value: "female" },
              ],
            },
            {
              name: "validFrom",
              type: "date",
              label: "Действует с",
              required: true,
              admin: { date: { pickerAppearance: "dayOnly", displayFormat: "dd.MM.yyyy" } },
            },
          ],
        },
        strokeRow("freestyle"),
        strokeRow("backstroke"),
        strokeRow("breaststroke"),
        strokeRow("butterfly"),
        strokeRow("medley"),
      ],
    },
  ],
};
