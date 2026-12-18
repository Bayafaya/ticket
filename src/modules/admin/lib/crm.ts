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

export type SubscriptionStatus = "upcoming" | "active" | "grace" | "exhausted" | "expired";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  upcoming: "Не начался",
  active: "Активен",
  grace: "Заморозка",
  exhausted: "Занятия закончились",
  expired: "Срок истёк",
};

/**
 * Сколько дней «заморозки» после окончания срока, если у абонемента не указано
 * (старые абонементы, тип абонемента без значения).
 */
export const DEFAULT_GRACE_DAYS = 10;

type SubscriptionLike = {
  startDate: string;
  endDate?: string | null;
  sessionsTotal?: number | null;
  sessionsUsed?: number | null;
  graceDays?: number | null;
};

/** Дней автоматической заморозки после окончания срока. */
export const graceDaysOf = (sub: { graceDays?: number | null }): number =>
  Math.max(sub.graceDays ?? DEFAULT_GRACE_DAYS, 0);

/**
 * Последний день, когда с абонемента можно списать занятие: окончание + заморозка ("YYYY-MM-DD").
 * null — у абонемента нет даты окончания.
 */
export const lastUsableDay = (sub: { endDate?: string | null; graceDays?: number | null }) =>
  sub.endDate ? addDaysToKey(toDayKey(sub.endDate), graceDaysOf(sub)) : null;

/**
 * Статус абонемента. «Заморозка» — срок закончился, но занятия остались: их можно
 * доходить ещё graceDays дней (по умолчанию 10).
 */
export const getSubscriptionStatus = (
  sub: SubscriptionLike,
  today: string = toDayKey(new Date()),
): SubscriptionStatus => {
  if ((sub.sessionsUsed ?? 0) >= (sub.sessionsTotal ?? 0)) return "exhausted";
  if (sub.endDate && today > toDayKey(sub.endDate)) {
    return today <= (lastUsableDay(sub) as string) ? "grace" : "expired";
  }
  if (today < toDayKey(sub.startDate)) return "upcoming";
  return "active";
};

/** С абонемента можно списывать занятия (действует или идёт заморозка). */
export const isUsableStatus = (status: SubscriptionStatus) =>
  status === "active" || status === "grace";

/**
 * Ищет абонемент ученика, с которого можно списать занятие в указанный день:
 * дата попадает в срок действия (включая заморозку после окончания) и остались занятия.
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
        (!sub.endDate || (lastUsableDay(sub) as string) >= day) &&
        (sub.sessionsUsed ?? 0) < (sub.sessionsTotal ?? 0),
    ) ?? null
  );
};

/** Сколько посещений списано с абонемента (по журналу). */
export const countSubscriptionAttendances = async (
  req: PayloadRequest,
  subscriptionId: number | string,
) => {
  const { totalDocs } = await req.payload.count({
    collection: "attendances",
    where: { subscription: { equals: subscriptionId } },
    req,
  });
  return totalDocs;
};

/**
 * Пересчитывает количество использованных занятий абонемента:
 * посещения по журналу + «использовано раньше» (до ввода абонемента в систему).
 */
export const recountSubscription = async (
  req: PayloadRequest,
  subscriptionId: number | string | null,
) => {
  if (subscriptionId === null) return;

  const [attended, sub] = await Promise.all([
    countSubscriptionAttendances(req, subscriptionId),
    req.payload.findByID({
      collection: "subscriptions",
      id: subscriptionId,
      depth: 0,
      req,
      select: { sessionsUsedBefore: true },
    }),
  ]);

  await req.payload.update({
    collection: "subscriptions",
    id: subscriptionId,
    data: { sessionsUsed: attended + (sub.sessionsUsedBefore ?? 0) },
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

/**
 * Склонение: plural(5, ["занятие", "занятия", "занятий"]) -> "занятий".
 */
export const plural = (n: number, forms: [string, string, string]) => {
  const n10 = Math.abs(n) % 10;
  const n100 = Math.abs(n) % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
  return forms[2];
};

const WEEKDAY_BY_UTC_DAY = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** День недели ("mon"…"sun") для ключа дня "YYYY-MM-DD". */
export const weekdayOfKey = (key: string): string =>
  WEEKDAY_BY_UTC_DAY[new Date(`${key}T00:00:00Z`).getUTCDay()];

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Минуты от полуночи в часовом поясе приложения: 18:05 -> 1085. */
export const minutesOfDay = (date: string | Date): number => {
  const [h, m] = timeFormatter.format(new Date(date)).split(":").map(Number);
  return h * 60 + m;
};

/** "ЧЧ:ММ" -> минуты от полуночи. */
export const parseClock = (value: string): number => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

/** "ЧЧ:ММ" в часовом поясе приложения. */
export const formatClock = (date: string | Date): string => timeFormatter.format(new Date(date));

/**
 * Опоздание в минутах относительно ближайшего по времени занятия группы в этот день недели.
 * null — если в этот день у группы нет занятия по расписанию (или пришёл сильно позже начала).
 */
export const lateMinutesFor = (
  schedule: { weekday: string; time: string }[] | null | undefined,
  arrivedAt: string | Date,
): number | null => {
  const day = toDayKey(arrivedAt);
  const weekday = weekdayOfKey(day);
  const arrived = minutesOfDay(arrivedAt);
  const starts = (schedule ?? [])
    .filter((s) => s.weekday === weekday && /^\d{2}:\d{2}$/.test(s.time))
    .map((s) => parseClock(s.time));
  if (!starts.length) return null;
  const start = starts.reduce((a, b) => (Math.abs(b - arrived) < Math.abs(a - arrived) ? b : a));
  const diff = arrived - start;
  // Пришёл больше чем через 2 часа после начала — это не это занятие
  if (diff > 120) return null;
  return Math.max(diff, 0);
};

export const ADJUSTMENT_KIND_OPTIONS = [
  { label: "Заморозка", value: "freeze" },
  { label: "Продление срока", value: "extend" },
  { label: "Бонусные занятия", value: "bonus" },
];

export type AdjustmentLike = {
  kind?: string | null;
  date?: string | null;
  days?: number | null;
  sessions?: number | null;
};

/** Сколько дней и занятий добавляют строки «Заморозки, продления, бонусы». */
export const adjustmentTotals = (adjustments: AdjustmentLike[] | null | undefined) => {
  let days = 0;
  let sessions = 0;
  for (const a of adjustments ?? []) {
    if (a.kind === "bonus") sessions += a.sessions ?? 0;
    else days += a.days ?? 0;
  }
  return { days, sessions };
};

/** Периоды заморозки [from; to] (ключи дней, включительно). */
export const freezePeriods = (adjustments: AdjustmentLike[] | null | undefined) =>
  (adjustments ?? [])
    .filter((a) => a.kind === "freeze" && a.date && (a.days ?? 0) > 0)
    .map((a) => {
      const from = toDayKey(a.date as string);
      return { from, to: addDaysToKey(from, (a.days as number) - 1) };
    });
