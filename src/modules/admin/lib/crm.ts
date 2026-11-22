import type { PayloadRequest } from "payload";

/**
 * Часовой пояс, в котором считаются "календарные дни"
 * (начало/конец абонемента, дата занятия).
 */
const TIMEZONE = process.env.APP_TIMEZONE || "Asia/Bishkek";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const humanFormatter = new Intl.DateTimeFormat("ru-RU", {
  timeZone: TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/**
 * Дата -> "YYYY-MM-DD" в часовом поясе приложения.
 */
export const toDayKey = (date: string | Date): string =>
  dayFormatter.format(new Date(date));

/**
 * Дата -> "dd.mm.yyyy".
 */
export const formatDay = (date: string | Date): string =>
  humanFormatter.format(new Date(date));

/**
 * Произвольное форматирование даты (ru) в часовом поясе приложения.
 */
export const formatDate = (
  date: string | Date,
  options: Intl.DateTimeFormatOptions,
): string =>
  new Intl.DateTimeFormat("ru-RU", { timeZone: TIMEZONE, ...options }).format(
    new Date(date),
  );

export const addDays = (date: string | Date, days: number): Date =>
  new Date(new Date(date).getTime() + days * 24 * 60 * 60 * 1000);

/**
 * Достаёт id из поля-связи (может прийти как id или как объект).
 */
export const relId = (
  value: number | string | { id: number | string } | null | undefined,
): number | string | null => {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "object" ? value.id : value;
};

export type SubscriptionStatus = "upcoming" | "active" | "exhausted" | "expired";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  upcoming: "Не начался",
  active: "Активен",
  exhausted: "Занятия закончились",
  expired: "Срок истёк",
};

type SubscriptionLike = {
  startDate: string;
  endDate?: string | null;
  sessionsTotal?: number | null;
  sessionsUsed?: number | null;
};

export const getSubscriptionStatus = (
  sub: SubscriptionLike,
  today: string = toDayKey(new Date()),
): SubscriptionStatus => {
  if ((sub.sessionsUsed ?? 0) >= (sub.sessionsTotal ?? 0)) return "exhausted";
  if (sub.endDate && today > toDayKey(sub.endDate)) return "expired";
  if (today < toDayKey(sub.startDate)) return "upcoming";
  return "active";
};

/**
 * Ищет абонемент ученика, с которого можно списать занятие в указанный день:
 * дата попадает в срок действия и остались занятия.
 * Если подходящих несколько — берётся тот, что заканчивается раньше.
 */
export const findAvailableSubscription = async (
  req: PayloadRequest,
  studentId: number | string,
  date: string | Date,
) => {
  const day = toDayKey(date);
  const { docs } = await req.payload.find({
    collection: "subscriptions",
    where: { student: { equals: studentId } },
    sort: "endDate",
    depth: 0,
    limit: 100,
    pagination: false,
    req,
  });

  return (
    docs.find(
      (sub) =>
        toDayKey(sub.startDate) <= day &&
        (!sub.endDate || toDayKey(sub.endDate) >= day) &&
        (sub.sessionsUsed ?? 0) < (sub.sessionsTotal ?? 0),
    ) ?? null
  );
};

/**
 * Пересчитывает количество использованных занятий абонемента по журналу посещений.
 */
export const recountSubscription = async (
  req: PayloadRequest,
  subscriptionId: number | string | null,
) => {
  if (subscriptionId === null) return;

  const { totalDocs } = await req.payload.count({
    collection: "attendances",
    where: { subscription: { equals: subscriptionId } },
    req,
  });

  await req.payload.update({
    collection: "subscriptions",
    id: subscriptionId,
    data: { sessionsUsed: totalDocs },
    depth: 0,
    req,
  });
};

export const WEEKDAY_OPTIONS = [
  { label: "Понедельник", value: "mon", short: "Пн" },
  { label: "Вторник", value: "tue", short: "Вт" },
  { label: "Среда", value: "wed", short: "Ср" },
  { label: "Четверг", value: "thu", short: "Чт" },
  { label: "Пятница", value: "fri", short: "Пт" },
  { label: "Суббота", value: "sat", short: "Сб" },
  { label: "Воскресенье", value: "sun", short: "Вс" },
];

/**
 * Разница в календарных днях между двумя ключами "YYYY-MM-DD".
 */
export const daysBetween = (fromKey: string, toKey: string): number =>
  Math.round((Date.parse(toKey) - Date.parse(fromKey)) / 86400000);

/** "YYYY-MM-DD" + n дней -> "YYYY-MM-DD" (календарная арифметика, без часовых поясов). */
export const addDaysToKey = (key: string, n: number): string =>
  new Date(Date.parse(`${key}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Понедельник недели, в которую входит день "YYYY-MM-DD". */
export const weekStartKey = (key: string): string => {
  const weekday = new Date(`${key}T00:00:00Z`).getUTCDay(); // 0 = вс
  return addDaysToKey(key, weekday === 0 ? -6 : 1 - weekday);
};

export const isDayKey = (value: unknown): value is string =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

/**
 * Широкий диапазон timestamp'ов для запроса в БД по календарным дням [fromKey; toKey]
 * в любом часовом поясе. Результат нужно дофильтровать через toDayKey().
 */
export const dayKeyQueryRange = (fromKey: string, toKey: string) => ({
  greater_than_equal: new Date(Date.parse(`${fromKey}T00:00:00Z`) - 86400000).toISOString(),
  less_than: new Date(Date.parse(`${toKey}T00:00:00Z`) + 2 * 86400000).toISOString(),
});
