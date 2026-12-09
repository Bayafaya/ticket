import { formatDate } from "@/modules/admin/lib/crm";

export { plural } from "@/modules/admin/lib/crm";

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
