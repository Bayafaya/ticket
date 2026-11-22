export const STROKE_OPTIONS = [
  { label: "Вольный стиль", value: "freestyle" },
  { label: "На спине", value: "backstroke" },
  { label: "Брасс", value: "breaststroke" },
  { label: "Баттерфляй", value: "butterfly" },
  { label: "Комплекс", value: "medley" },
];

export const STROKE_SHORT: Record<string, string> = {
  freestyle: "в/с",
  backstroke: "на спине",
  breaststroke: "брасс",
  butterfly: "батт.",
  medley: "к/п",
};

export const POOL_OPTIONS = [
  { label: "25 м", value: "25" },
  { label: "50 м", value: "50" },
];

export const RESULT_KIND_OPTIONS = [
  { label: "Тренировка", value: "training" },
  { label: "Соревнование", value: "competition" },
];

export const distanceName = (length: number, stroke: string) =>
  `${length} м ${STROKE_SHORT[stroke] ?? stroke}`;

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
