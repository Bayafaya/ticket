/**
 * Очки World Aquatics (бывшие «очки FINA»): P = 1000 · (B / T)³, дробная часть отбрасывается.
 * B — базовое время (ровно 1000 очков), T — время заплыва; оба в сотых секунды.
 *
 * Базовые времена World Aquatics пересматривает раз в год, отдельно для бассейна (25 / 50 м) и пола:
 * короткая вода (25 м) — с 1 сентября, длинная (50 м) — с 1 января. Результат считается по таблице,
 * которая действовала в день заплыва. Таблицы редактируются в админке (глобал `wa-points`);
 * здесь — встроенные значения на случай, если там пусто.
 *
 * Модуль без зависимостей от Payload — его использует и калькулятор в браузере.
 */
import { formatSwimTime, parseSwimTime } from "./swim";

export type WaCourse = "25" | "50";
export type WaGender = "male" | "female";

export const WA_GENDER_OPTIONS: { label: string; value: WaGender }[] = [
  { label: "Мужской", value: "male" },
  { label: "Женский", value: "female" },
];

/** Подписи таблиц: так они называются у World Aquatics (Men / Women). */
export const WA_GENDER_TABLE: Record<WaGender, string> = { male: "мужчины", female: "женщины" };

export const WA_COURSE_OPTIONS: { label: string; value: WaCourse }[] = [
  { label: "25 м (короткая вода)", value: "25" },
  { label: "50 м (длинная вода)", value: "50" },
];

export const isWaCourse = (v: unknown): v is WaCourse => v === "25" || v === "50";
export const isWaGender = (v: unknown): v is WaGender => v === "male" || v === "female";

/** Личные дистанции World Aquatics в порядке колонок официальных таблиц. */
export const WA_EVENTS = [
  { key: "free50", stroke: "freestyle", length: 50, label: "50 в/с" },
  { key: "free100", stroke: "freestyle", length: 100, label: "100 в/с" },
  { key: "free200", stroke: "freestyle", length: 200, label: "200 в/с" },
  { key: "free400", stroke: "freestyle", length: 400, label: "400 в/с" },
  { key: "free800", stroke: "freestyle", length: 800, label: "800 в/с" },
  { key: "free1500", stroke: "freestyle", length: 1500, label: "1500 в/с" },
  { key: "back50", stroke: "backstroke", length: 50, label: "50 на спине" },
  { key: "back100", stroke: "backstroke", length: 100, label: "100 на спине" },
  { key: "back200", stroke: "backstroke", length: 200, label: "200 на спине" },
  { key: "breast50", stroke: "breaststroke", length: 50, label: "50 брасс" },
  { key: "breast100", stroke: "breaststroke", length: 100, label: "100 брасс" },
  { key: "breast200", stroke: "breaststroke", length: 200, label: "200 брасс" },
  { key: "fly50", stroke: "butterfly", length: 50, label: "50 батт." },
  { key: "fly100", stroke: "butterfly", length: 100, label: "100 батт." },
  { key: "fly200", stroke: "butterfly", length: 200, label: "200 батт." },
  // 100 м комплекс плавают только на короткой воде
  { key: "im100", stroke: "medley", length: 100, label: "100 к/п", shortOnly: true },
  { key: "im200", stroke: "medley", length: 200, label: "200 к/п" },
  { key: "im400", stroke: "medley", length: 400, label: "400 к/п" },
] as const;

export type WaEvent = (typeof WA_EVENTS)[number];
export type WaEventKey = WaEvent["key"];

const isShortOnly = (e: WaEvent) => "shortOnly" in e && e.shortOnly;

/** Дистанции, которые есть в таблице этого бассейна. */
export const waEventsFor = (course: WaCourse): WaEvent[] =>
  WA_EVENTS.filter((e) => course === "25" || !isShortOnly(e));

export type WaTable = {
  course: WaCourse;
  gender: WaGender;
  /** С какого дня действует ("YYYY-MM-DD"). */
  validFrom: string;
  /** Базовые времена в сотых секунды. */
  times: Partial<Record<WaEventKey, number>>;
};

/** Миллисекунды → сотые (так записаны времена в таблицах World Aquatics). */
export const toHundredths = (ms: number) => Math.round(ms / 10);

const THOUSAND = BigInt(1000);

/** Очки за время `timeCs` при базовом времени `baseCs` (оба в сотых). Считаем в целых — без ошибок округления. */
export const waPoints = (baseCs: number, timeCs: number): number => {
  if (baseCs <= 0 || timeCs <= 0) return 0;
  const b = BigInt(baseCs);
  const t = BigInt(timeCs);
  return Number((THOUSAND * b * b * b) / (t * t * t));
};

/** Самое медленное время (в сотых), за которое дают не меньше `points` очков. */
export const waTimeForPoints = (baseCs: number, points: number): number | null => {
  if (baseCs <= 0 || !Number.isFinite(points) || points <= 0) return null;
  let t = Math.floor(baseCs * Math.cbrt(1000 / points)) + 2;
  while (t > 1 && waPoints(baseCs, t) < points) t--;
  return waPoints(baseCs, t) >= points ? t : null;
};

/**
 * Дистанция World Aquatics для дисциплины: плавательный стиль + длина без «названия упражнения»
 * («25 м ноги кролем», «50 м в ластах» — не официальные дистанции). null — очков нет.
 */
export const waEventFor = (
  d: { stroke?: string | null; length?: number | null; title?: string | null },
  course: WaCourse,
): WaEvent | null =>
  d.title?.trim()
    ? null
    : (waEventsFor(course).find((e) => e.stroke === d.stroke && e.length === d.length) ?? null);

/** Таблица, действовавшая в этот день; для дней раньше первой таблицы — самая ранняя. */
export const pickWaTable = (
  tables: WaTable[],
  course: WaCourse,
  gender: WaGender,
  day: string,
): WaTable | null => {
  const list = tables
    .filter((t) => t.course === course && t.gender === gender)
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  return [...list].reverse().find((t) => t.validFrom <= day) ?? list[0] ?? null;
};

/** Очки результата или null, если их нет (не тот стиль/длина, не указан пол или бассейн). */
export const computeWaPoints = ({
  tables,
  gender,
  pool,
  distance,
  valueMs,
  day,
}: {
  tables: WaTable[];
  gender: unknown;
  pool: unknown;
  distance: { stroke?: string | null; length?: number | null; title?: string | null } | null;
  valueMs: number | null | undefined;
  day: string;
}): number | null => {
  if (!isWaGender(gender) || !isWaCourse(pool) || !distance || !valueMs) return null;
  const event = waEventFor(distance, pool);
  if (!event) return null;
  const base = pickWaTable(tables, pool, gender, day)?.times[event.key];
  return base ? waPoints(base, toHundredths(valueMs)) : null;
};

/** "1:05.32" из сотых. */
export const formatHundredths = (cs: number) => formatSwimTime(cs * 10);

/** Строка времён в порядке колонок таблицы → базовые времена. Пропущенные/кривые — пропускаются. */
const parseLine = (course: WaCourse, line: string) => {
  const values = line.trim().split(/\s+/);
  const times: WaTable["times"] = {};
  waEventsFor(course).forEach((e, i) => {
    const ms = parseSwimTime(values[i]);
    if (ms) times[e.key] = toHundredths(ms);
  });
  return times;
};

/**
 * Официальные базовые времена (строка «1000 очков»), документы World Aquatics
 * «Points Base Times SCM and LCM» 01.2026 и 09.2026.
 */
export const BUILTIN_WA_TABLES: WaTable[] = [
  {
    course: "25",
    gender: "male",
    validFrom: "2025-09-01",
    line: "19.90 44.84 1:38.61 3:32.25 7:20.46 14:06.88 22.11 48.33 1:45.63 24.95 55.28 2:00.16 21.32 47.71 1:46.85 49.28 1:48.88 3:54.81",
  },
  {
    course: "25",
    gender: "female",
    validFrom: "2025-09-01",
    line: "22.83 50.25 1:50.31 3:50.25 7:57.42 15:08.24 25.23 54.02 1:58.04 28.37 1:02.36 2:12.50 23.94 52.71 1:59.32 55.11 2:01.63 4:15.48",
  },
  {
    course: "50",
    gender: "male",
    validFrom: "2026-01-01",
    line: "20.91 46.40 1:42.00 3:39.96 7:32.12 14:30.67 23.55 51.60 1:51.92 25.95 56.88 2:05.48 22.27 49.45 1:50.34 1:52.69 4:02.50",
  },
  {
    course: "50",
    gender: "female",
    validFrom: "2026-01-01",
    line: "23.61 51.71 1:52.23 3:54.18 8:04.12 15:20.48 26.86 57.13 2:03.14 29.16 1:04.13 2:17.55 24.43 54.60 2:01.81 2:05.70 4:23.65",
  },
  {
    course: "25",
    gender: "male",
    validFrom: "2026-09-01",
    line: "19.90 44.84 1:38.61 3:32.25 7:20.46 14:06.88 22.11 48.16 1:45.12 24.95 55.28 1:59.52 21.32 47.68 1:46.85 49.28 1:48.88 3:54.81",
  },
  {
    course: "25",
    gender: "female",
    validFrom: "2026-09-01",
    line: "22.83 49.93 1:49.36 3:50.25 7:54.00 15:08.24 25.23 54.02 1:57.33 28.37 1:02.36 2:12.50 23.72 52.71 1:59.32 55.11 2:01.63 4:15.48",
  },
].map(({ line, ...t }) => ({ ...(t as Omit<WaTable, "times">), times: parseLine(t.course as WaCourse, line) }));
