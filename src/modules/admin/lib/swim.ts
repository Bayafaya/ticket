import { plural } from "./crm";

/** Плавательные стили: у дисциплины обязательна длина, результат — время. */
export const SWIM_STROKES = ["freestyle", "backstroke", "breaststroke", "butterfly", "medley"];

/** Разделы дисциплин (поле `stroke` у дистанции). Порядок = порядок вкладок в рейтинге. */
export const STROKE_OPTIONS = [
  { label: "Вольный стиль", value: "freestyle" },
  { label: "На спине", value: "backstroke" },
  { label: "Брасс", value: "breaststroke" },
  { label: "Баттерфляй", value: "butterfly" },
  { label: "Комплекс", value: "medley" },
  { label: "Упражнения в воде", value: "drill" },
  { label: "ОФП / суша", value: "dryland" },
];

export const STROKE_SHORT: Record<string, string> = {
  freestyle: "в/с",
  backstroke: "на спине",
  breaststroke: "брасс",
  butterfly: "батт.",
  medley: "к/п",
  drill: "упражнение",
  dryland: "ОФП",
};

/** Подписи вкладок разделов в кабинете (как на эскизе тренера). */
export const STROKE_TAB: Record<string, string> = {
  freestyle: "В/с",
  backstroke: "Н/с",
  breaststroke: "Брасс",
  butterfly: "Дельфин",
  medley: "К/п",
  drill: "Упражнения",
  dryland: "ОФП",
};

export const isSwimStroke = (stroke: string | null | undefined) =>
  SWIM_STROKES.includes(stroke ?? "");

/** Раздел «на суше» — бассейн к результату не относится. */
export const isDryland = (stroke: string | null | undefined) => stroke === "dryland";

export const POOL_OPTIONS = [
  { label: "25 м", value: "25" },
  { label: "50 м", value: "50" },
];

export const RESULT_KIND_OPTIONS = [
  { label: "Тренировка", value: "training" },
  { label: "Соревнование", value: "competition" },
];

export const RESULT_SOURCE_OPTIONS = [
  { label: "Тренер", value: "coach" },
  { label: "Ученик (из кабинета)", value: "student" },
];

/**
 * Что и как измеряется в дисциплине.
 * time — время, меньше = лучше (заплывы, бег);
 * time_more — время, больше = лучше (планка, задержка дыхания);
 * reps — количество раз, больше = лучше (отжимания, пресс);
 * meters — метры, больше = лучше (нырок в длину).
 */
export type Measure = "time" | "time_more" | "reps" | "meters";

export const MEASURE_OPTIONS: { label: string; value: Measure }[] = [
  { label: "Время — меньше лучше", value: "time" },
  { label: "Время — больше лучше (планка, задержка дыхания)", value: "time_more" },
  { label: "Количество раз — больше лучше", value: "reps" },
  { label: "Метры — больше лучше (нырок)", value: "meters" },
];

export const toMeasure = (value: string | null | undefined): Measure =>
  value === "time_more" || value === "reps" || value === "meters" ? value : "time";

export const isTimeMeasure = (m: Measure) => m === "time" || m === "time_more";

/** Меньше значение — лучше (только для обычного времени). */
export const lowerIsBetter = (m: Measure) => m === "time";

/** < 0 — `a` лучше `b`, > 0 — хуже, 0 — одинаково. */
export const compareValues = (a: number, b: number, m: Measure) =>
  lowerIsBetter(m) ? a - b : b - a;

export const MEASURE_HINT: Record<Measure, string> = {
  time: "Время: 32.15 или 1:05.32",
  time_more: "Время: 45 или 1:30.5",
  reps: "Количество раз: 25",
  meters: "Метры: 18 или 18.5",
};

type DisciplineLike = {
  length?: number | null;
  stroke?: string | null;
  title?: string | null;
};

/** «100 м в/с», «25 м ноги кролем», «Отжимания». */
export const disciplineName = ({ length, stroke, title }: DisciplineLike) =>
  [length ? `${length} м` : "", title?.trim() || STROKE_SHORT[stroke ?? ""] || stroke || ""]
    .filter(Boolean)
    .join(" ");

/**
 * Разбирает время заплыва: "32.15", "1:05.32", "1:05", "16:30.5", "1:02:03.4".
 * Возвращает миллисекунды или null, если формат неверный.
 */
export const parseSwimTime = (input: string | null | undefined): number | null => {
  if (!input) return null;
  const value = input.trim().replace(",", ".");
  const match = value.match(/^(?:(\d+):)?(?:(\d+):)?(\d+)(?:\.(\d{1,3}))?$/);
  if (!match) return null;

  const [, a, b, s, frac] = match;
  const hours = a !== undefined && b !== undefined ? Number(a) : 0;
  const minutes = b !== undefined ? Number(b) : a !== undefined ? Number(a) : 0;
  const seconds = Number(s);

  // Если указаны минуты, секунды должны быть < 60
  if ((a !== undefined || b !== undefined) && seconds >= 60) return null;
  if (b !== undefined && minutes >= 60) return null;

  const ms = frac ? Number(frac.padEnd(3, "0")) : 0;
  const total = ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms;
  return total > 0 ? total : null;
};

/**
 * Миллисекунды -> "1:05.32" / "32.15" (сотые доли).
 */
export const formatSwimTime = (ms: number): string => {
  const totalHundredths = Math.round(ms / 10);
  const hundredths = totalHundredths % 100;
  const totalSeconds = Math.floor(totalHundredths / 100);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const hh = String(hundredths).padStart(2, "0");
  return minutes > 0
    ? `${minutes}:${String(seconds).padStart(2, "0")}.${hh}`
    : `${seconds}.${hh}`;
};

/**
 * Разница во времени: "−0.45 с" (быстрее) / "+1.20 с" (медленнее).
 */
export const formatSwimDiff = (diffMs: number): string => {
  if (Math.round(diffMs / 10) === 0) return "±0.00 с";
  const sign = diffMs < 0 ? "−" : "+";
  const abs = Math.abs(diffMs);
  const body = abs >= 60000 ? formatSwimTime(abs) : (abs / 1000).toFixed(2);
  return `${sign}${body} с`;
};

const trimNumber = (n: number) => String(Math.round(n * 100) / 100);

/**
 * Разбирает введённый результат. Время -> мс, раз -> целое, метры -> число.
 * null — если формат неверный.
 */
export const parseResultValue = (
  input: string | null | undefined,
  measure: Measure,
): number | null => {
  if (isTimeMeasure(measure)) return parseSwimTime(input);
  const value = (input ?? "").trim().replace(",", ".");
  if (measure === "reps") {
    return /^\d{1,5}$/.test(value) && Number(value) > 0 ? Number(value) : null;
  }
  return /^\d{1,5}(\.\d{1,2})?$/.test(value) && Number(value) > 0 ? Number(value) : null;
};

/** Значение без единиц: "1:05.32", "25", "18.5". */
export const formatResultValue = (value: number, measure: Measure) =>
  isTimeMeasure(measure) ? formatSwimTime(value) : trimNumber(value);

const REPS: [string, string, string] = ["раз", "раза", "раз"];

/** Значение с единицами: "1:05.32", "25 раз", "18.5 м". */
export const formatResultWithUnit = (value: number, measure: Measure) => {
  if (isTimeMeasure(measure)) return formatSwimTime(value);
  if (measure === "reps") return `${value} ${plural(value, REPS)}`;
  return `${trimNumber(value)} м`;
};

/** Разница двух значений: "−0.45 с", "+3 раза", "+2.5 м". */
export const formatResultDiff = (diff: number, measure: Measure) => {
  if (isTimeMeasure(measure)) return formatSwimDiff(diff);
  if (diff === 0) return measure === "reps" ? "±0" : "±0 м";
  const sign = diff < 0 ? "−" : "+";
  const abs = Math.abs(diff);
  return measure === "reps"
    ? `${sign}${abs} ${plural(abs, REPS)}`
    : `${sign}${trimNumber(abs)} м`;
};
