import { formatDate } from "@/modules/admin/lib/crm";

/**
 * Склонение: plural(5, ["занятие", "занятия", "занятий"]) -> "занятий".
 */
export const plural = (n: number, forms: [string, string, string]) => {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
  return forms[2];
};

/**
 * "1 дек." / "1 дек. 2025" — год только если не текущий.
 */
export const shortDate = (date: string) => {
  const sameYear =
    formatDate(date, { year: "numeric" }) === formatDate(new Date(), { year: "numeric" });
  return formatDate(date, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
};

/**
 * "пн, 1 дек."
 */
export const shortDateWithWeekday = (date: string) =>
  `${formatDate(date, { weekday: "short" })}, ${shortDate(date)}`;

/** Форматирует ключ дня "YYYY-MM-DD" как календарную дату (без сдвига часового пояса). */
export const formatDayKey = (key: string, options: Intl.DateTimeFormatOptions) =>
  formatDate(`${key}T12:00:00Z`, { ...options, timeZone: "UTC" });
