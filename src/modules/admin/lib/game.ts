/**
 * Игровая часть: звания (опыт), награды, рейтинги.
 * Чистые функции без Payload — данные готовит loadGameInput (gameData.ts).
 * Всё считается на лету из журнала посещений, результатов и абонементов, в БД ничего не хранится.
 */
import { addDaysToKey, weekdayOfKey } from "./crm";
import { compareValues, type Measure } from "./swim";

export const SPORT_RANK_OPTIONS = [
  { label: "3 юношеский", value: "y3" },
  { label: "2 юношеский", value: "y2" },
  { label: "1 юношеский", value: "y1" },
  { label: "3 разряд", value: "r3" },
  { label: "2 разряд", value: "r2" },
  { label: "1 разряд", value: "r1" },
  { label: "КМС", value: "kms" },
  { label: "МС", value: "ms" },
  { label: "МСМК", value: "msmk" },
];

export const sportRankLabel = (value: string | null | undefined) =>
  SPORT_RANK_OPTIONS.find((o) => o.value === value)?.label ?? null;

/** Звания по опыту. Цвет — цвет профиля ученика в кабинете. */
export const TITLES = [
  { name: "Капелька", emoji: "💧", minXp: 0, color: "#7f93a8" },
  { name: "Головастик", emoji: "🐸", minXp: 150, color: "#3fae6a" },
  { name: "Малёк", emoji: "🐟", minXp: 400, color: "#1aa6b7" },
  { name: "Черепаха", emoji: "🐢", minXp: 800, color: "#2f86d6" },
  { name: "Тюлень", emoji: "🦭", minXp: 1300, color: "#5b6ee1" },
  { name: "Дельфин", emoji: "🐬", minXp: 2000, color: "#8a55d6" },
  { name: "Акула", emoji: "🦈", minXp: 3000, color: "#e0663a" },
  { name: "Кит", emoji: "🐋", minXp: 4500, color: "#d43f6a" },
  { name: "Посейдон", emoji: "🔱", minXp: 6500, color: "#e3a008" },
];

/** Сколько опыта за что. */
export const XP = { visit: 10, onTime: 5, newDiscipline: 25, record: 15 };

/** Минимум занятий в месяце, чтобы месяц засчитывался для наград за посещаемость/пунктуальность. */
export const MIN_MONTH_LESSONS = 4;

export type AwardId =
  | "attend1"
  | "attend3"
  | "attend6"
  | "attend12"
  | "punctual1"
  | "punctual3"
  | "punctual6"
  | "punctual12"
  | "records3"
  | "records5"
  | "records10"
  | "loyal12"
  | "allDisciplines";

export const AWARDS: { id: AwardId; emoji: string; name: string; hint: string; xp: number }[] = [
  { id: "attend1", emoji: "📅", name: "Месяц без пропусков", hint: "Ни одного пропуска за календарный месяц", xp: 50 },
  { id: "attend3", emoji: "🗓️", name: "3 месяца без пропусков", hint: "3 месяца подряд без пропусков", xp: 150 },
  { id: "attend6", emoji: "🏵️", name: "Полгода без пропусков", hint: "6 месяцев подряд без пропусков", xp: 300 },
  { id: "attend12", emoji: "👑", name: "Год без пропусков", hint: "12 месяцев подряд без пропусков", xp: 700 },
  { id: "punctual1", emoji: "⏰", name: "Месяц без опозданий", hint: "Все тренировки месяца — вовремя (отметка на ресепшене)", xp: 50 },
  { id: "punctual3", emoji: "⌚", name: "3 месяца без опозданий", hint: "3 месяца подряд без опозданий", xp: 150 },
  { id: "punctual6", emoji: "🕰️", name: "Полгода без опозданий", hint: "6 месяцев подряд без опозданий", xp: 300 },
  { id: "punctual12", emoji: "🎖️", name: "Год без опозданий", hint: "12 месяцев подряд без опозданий", xp: 700 },
  { id: "records3", emoji: "📈", name: "3 улучшения за месяц", hint: "Побить свой рекорд 3 раза за месяц", xp: 30 },
  { id: "records5", emoji: "🚀", name: "5 улучшений за месяц", hint: "Побить свой рекорд 5 раз за месяц", xp: 60 },
  { id: "records10", emoji: "⚡", name: "10 улучшений за месяц", hint: "Побить свой рекорд 10 раз за месяц", xp: 120 },
  { id: "loyal12", emoji: "💎", name: "12 абонементов за год", hint: "Абонемент каждый месяц в течение года", xp: 300 },
  { id: "allDisciplines", emoji: "🏅", name: "Все дисциплины", hint: "Есть результат во всех дисциплинах рейтинга", xp: 200 },
];

// ---------- Входные данные ----------

export type GameStudent = {
  id: number;
  name: string;
  isActive: boolean;
  groupIds: number[];
  /** Дни недели занятий всех групп ученика, по одному на каждое занятие в расписании. */
  slots: string[];
};

export type GameDiscipline = {
  id: number;
  name: string;
  stroke: string;
  length: number | null;
  title: string | null;
  measure: Measure;
  isActive: boolean;
};

export type GameResult = {
  id: number;
  studentId: number;
  disciplineId: number;
  pool: string | null;
  value: number;
  text: string;
  day: string;
};

/** Проведённое занятие (есть хотя бы один отмеченный). */
export type GameLesson = { id: number; groupId: number; day: string };

export type GameAttendance = {
  studentId: number;
  lessonId: number | null;
  subscriptionId: number | null;
  day: string;
  arrivedAt: string | null;
  lateMinutes: number | null;
};

export type GameSubscription = {
  id: number;
  studentId: number;
  /**
   * С какого дня ученик «должен ходить» по абонементу: начало, а у перенесённого из тетради
   * (с «использовано раньше») — день ввода в программу, раньше отметок нет.
   */
  start: string;
  /** Начало абонемента по документу — для награды «12 абонементов за год». */
  bought: string;
  /** Последний день, когда можно списать занятие: окончание + заморозка после окончания. */
  end: string;
  total: number;
  used: number;
  freezes: { from: string; to: string }[];
};

export type GameInput = {
  today: string;
  lateGraceMinutes: number;
  students: GameStudent[];
  disciplines: GameDiscipline[];
  results: GameResult[];
  lessons: GameLesson[];
  attendances: GameAttendance[];
  subscriptions: GameSubscription[];
};

// ---------- Вспомогательное ----------

const monthOf = (day: string) => day.slice(0, 7);

const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

const lastDayOfMonth = (month: string) => addDaysToKey(`${nextMonth(month)}-01`, -1);

const inRanges = (day: string, ranges: { from: string; to: string }[]) =>
  ranges.some((r) => r.from <= day && day <= r.to);

const push = <K, V>(map: Map<K, V[]>, key: K, value: V) => {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
};

/** Места с учётом равенства: 1, 2, 2, 4. `same` — равны ли соседние строки. */
export const assignPlaces = <T>(sorted: T[], same: (a: T, b: T) => boolean) => {
  const places: number[] = [];
  sorted.forEach((row, i) => {
    places.push(i > 0 && same(sorted[i - 1], row) ? places[i - 1] : i + 1);
  });
  return sorted.map((row, i) => ({ ...row, place: places[i] }));
};

export const titleForXp = (xp: number) => {
  let index = 0;
  TITLES.forEach((t, i) => {
    if (xp >= t.minXp) index = i;
  });
  const title = TITLES[index];
  const next = TITLES[index + 1] ?? null;
  return {
    index,
    ...title,
    nextName: next?.name ?? null,
    nextXp: next?.minXp ?? null,
    /** 0..1 — прогресс до следующего звания. */
    progress: next ? (xp - title.minXp) / (next.minXp - title.minXp) : 1,
  };
};

// ---------- Рейтинги по дисциплинам ----------

export type BoardRow = { studentId: number; value: number; text: string; day: string };

export type Board = {
  key: string;
  discipline: GameDiscipline;
  pool: string | null;
  /** Лучший результат каждого (занимающегося) ученика, от лучшего к худшему. */
  rows: BoardRow[];
};

const buildBoards = (input: GameInput, active: Set<number>): Board[] => {
  const disciplines = new Map(input.disciplines.filter((d) => d.isActive).map((d) => [d.id, d]));
  const boards = new Map<string, { discipline: GameDiscipline; pool: string | null; best: Map<number, BoardRow> }>();

  for (const r of input.results) {
    const d = disciplines.get(r.disciplineId);
    if (!d || !active.has(r.studentId)) continue;
    const key = `${d.id}-${r.pool ?? "-"}`;
    let board = boards.get(key);
    if (!board) boards.set(key, (board = { discipline: d, pool: r.pool, best: new Map() }));
    const cur = board.best.get(r.studentId);
    if (!cur || compareValues(r.value, cur.value, d.measure) < 0) {
      board.best.set(r.studentId, { studentId: r.studentId, value: r.value, text: r.text, day: r.day });
    }
  }

  return [...boards.entries()].map(([key, { discipline, pool, best }]) => ({
    key,
    discipline,
    pool,
    rows: [...best.values()].sort(
      (a, b) => compareValues(a.value, b.value, discipline.measure) || a.day.localeCompare(b.day),
    ),
  }));
};

/** Строки рейтинга дисциплины среди `scope` (null — все) с местами. */
export const rankBoard = (board: Board, scope: Set<number> | null) =>
  assignPlaces(
    board.rows.filter((r) => !scope || scope.has(r.studentId)),
    (a, b) => a.value === b.value,
  );

// ---------- Профиль ученика ----------

export type AwardState = {
  id: AwardId;
  emoji: string;
  name: string;
  hint: string;
  xp: number;
  count: number;
  progress: { value: number; target: number; label: string } | null;
};

export type MonthAttendance = {
  /** Занятия месяца, на которые ученик должен был прийти (уже прошедшие). */
  expected: number;
  attended: number;
  /** Ещё будет по расписанию до конца месяца. */
  upcoming: number;
  onTime: number;
  late: number;
};

export type StudentProfile = {
  studentId: number;
  xp: number;
  title: ReturnType<typeof titleForXp>;
  awards: AwardState[];
  awardsEarned: number;
  month: MonthAttendance;
  /** Тренировок подряд без пропусков. */
  streak: number;
  disciplines: { done: number; total: number };
  stats: { visits: number; onTime: number; late: number; records: number; tried: number };
  /** Заморозка, действующая сегодня. */
  frozenUntil: string | null;
};

type Indexes = {
  lessonsByGroup: Map<number, GameLesson[]>;
  lessonsById: Map<number, GameLesson>;
  attendancesByStudent: Map<number, GameAttendance[]>;
  subsByStudent: Map<number, GameSubscription[]>;
  resultsByStudent: Map<number, GameResult[]>;
  disciplinesById: Map<number, GameDiscipline>;
  activeDisciplines: GameDiscipline[];
};

const buildIndexes = (input: GameInput): Indexes => {
  const lessonsByGroup = new Map<number, GameLesson[]>();
  input.lessons.forEach((l) => push(lessonsByGroup, l.groupId, l));
  const attendancesByStudent = new Map<number, GameAttendance[]>();
  input.attendances.forEach((a) => push(attendancesByStudent, a.studentId, a));
  const subsByStudent = new Map<number, GameSubscription[]>();
  input.subscriptions.forEach((s) => push(subsByStudent, s.studentId, s));
  const resultsByStudent = new Map<number, GameResult[]>();
  [...input.results]
    .sort((a, b) => a.day.localeCompare(b.day) || a.id - b.id)
    .forEach((r) => push(resultsByStudent, r.studentId, r));
  return {
    lessonsByGroup,
    lessonsById: new Map(input.lessons.map((l) => [l.id, l])),
    attendancesByStudent,
    subsByStudent,
    resultsByStudent,
    disciplinesById: new Map(input.disciplines.map((d) => [d.id, d])),
    activeDisciplines: input.disciplines.filter((d) => d.isActive),
  };
};

/** Серии «месяц удался» подряд -> сколько раз заработаны награды на 1/3/6/12 месяцев. */
const runAwards = (months: string[], ok: (m: string) => boolean) => {
  const counts = { 1: 0, 3: 0, 6: 0, 12: 0 };
  let run = 0;
  const flush = () => {
    counts[1] += run;
    counts[3] += Math.floor(run / 3);
    counts[6] += Math.floor(run / 6);
    counts[12] += Math.floor(run / 12);
  };
  for (const m of months) {
    if (ok(m)) run += 1;
    else {
      flush();
      run = 0;
    }
  }
  flush();
  // Текущая серия (заканчивается последним завершённым месяцем)
  let current = 0;
  for (let i = months.length - 1; i >= 0 && ok(months[i]); i -= 1) current += 1;
  return { counts, current };
};

const buildProfile = (
  input: GameInput,
  idx: Indexes,
  student: GameStudent,
): StudentProfile => {
  const { today } = input;
  const currentMonth = monthOf(today);
  const grace = input.lateGraceMinutes;
  const isLate = (a: GameAttendance) => a.lateMinutes !== null && a.lateMinutes > grace;
  const isOnTime = (a: GameAttendance) => Boolean(a.arrivedAt) && !isLate(a);

  const attendances = idx.attendancesByStudent.get(student.id) ?? [];
  const subs = idx.subsByStudent.get(student.id) ?? [];

  // Когда ученик «должен ходить»: срок абонемента вместе с заморозкой после окончания
  // (или до последнего занятия, если занятия кончились), кроме дней заморозки-паузы.
  const lastUsed = new Map<number, string>();
  for (const a of attendances) {
    if (a.subscriptionId === null) continue;
    const prev = lastUsed.get(a.subscriptionId);
    if (!prev || a.day > prev) lastUsed.set(a.subscriptionId, a.day);
  }
  const coverage = subs.flatMap((s) => {
    const used = lastUsed.get(s.id);
    if (s.used < s.total) return [{ from: s.start, to: s.end }];
    // Занятия кончились — до последнего списанного (перенесённый «уже отхоженный» — нигде)
    return used ? [{ from: s.start, to: used < s.end ? used : s.end }] : [];
  });
  const freezes = subs.flatMap((s) => s.freezes);
  const covered = (day: string) => inRanges(day, coverage) && !inRanges(day, freezes);

  // Ожидаемые занятия: проведённые занятия своих групп в покрытые дни (до сегодня)
  // + любые занятия, где ученик был.
  const attendedLessons = new Set(attendances.map((a) => a.lessonId).filter((id) => id !== null));
  const expected = new Map<string, { day: string; attended: boolean }>();
  for (const groupId of student.groupIds) {
    for (const l of idx.lessonsByGroup.get(groupId) ?? []) {
      if (l.day < today && covered(l.day)) {
        expected.set(`l${l.id}`, { day: l.day, attended: attendedLessons.has(l.id) });
      }
    }
  }
  attendances.forEach((a, i) => {
    expected.set(a.lessonId !== null ? `l${a.lessonId}` : `a${i}`, { day: a.day, attended: true });
  });
  const timeline = [...expected.values()].sort((a, b) => a.day.localeCompare(b.day));

  let streak = 0;
  for (let i = timeline.length - 1; i >= 0 && timeline[i].attended; i -= 1) streak += 1;

  // Помесячная статистика
  type MonthStat = { expected: number; attended: number; visits: number; checkedIn: number; late: number };
  const months = new Map<string, MonthStat>();
  const stat = (m: string) => {
    let s = months.get(m);
    if (!s) months.set(m, (s = { expected: 0, attended: 0, visits: 0, checkedIn: 0, late: 0 }));
    return s;
  };
  for (const e of timeline) {
    const s = stat(monthOf(e.day));
    s.expected += 1;
    if (e.attended) s.attended += 1;
  }
  for (const a of attendances) {
    const s = stat(monthOf(a.day));
    s.visits += 1;
    if (a.arrivedAt) s.checkedIn += 1;
    if (isLate(a)) s.late += 1;
  }

  // Завершённые месяцы от первого активного до прошлого
  const completeMonths: string[] = [];
  const firstMonth = [...months.keys()].sort()[0];
  if (firstMonth) {
    for (let m = firstMonth; m < currentMonth; m = nextMonth(m)) completeMonths.push(m);
  }
  const perfect = runAwards(completeMonths, (m) => {
    const s = months.get(m);
    return Boolean(s && s.expected >= MIN_MONTH_LESSONS && s.attended === s.expected);
  });
  const punctual = runAwards(completeMonths, (m) => {
    const s = months.get(m);
    return Boolean(s && s.visits >= MIN_MONTH_LESSONS && s.checkedIn === s.visits && s.late === 0);
  });

  // Текущий месяц: прошло + осталось по расписанию
  const cur = months.get(currentMonth) ?? { expected: 0, attended: 0, visits: 0, checkedIn: 0, late: 0 };
  const attendedToday = attendances.filter((a) => a.day === today).length;
  let upcoming = 0;
  for (let d = today; d <= lastDayOfMonth(currentMonth); d = addDaysToKey(d, 1)) {
    if (inRanges(d, freezes)) continue;
    const slots = student.slots.filter((w) => w === weekdayOfKey(d)).length;
    upcoming += d === today ? Math.max(slots - attendedToday, 0) : slots;
  }
  const monthAttendances = attendances.filter((a) => monthOf(a.day) === currentMonth);

  // Результаты: личные рекорды по сериям «дисциплина + бассейн»
  const results = idx.resultsByStudent.get(student.id) ?? [];
  const bestBySeries = new Map<string, number>();
  const recordsByMonth = new Map<string, number>();
  const tried = new Set<number>();
  let records = 0;
  for (const r of results) {
    const d = idx.disciplinesById.get(r.disciplineId);
    if (!d) continue;
    tried.add(d.id);
    const key = `${d.id}-${r.pool ?? "-"}`;
    const best = bestBySeries.get(key);
    if (best === undefined) bestBySeries.set(key, r.value);
    else if (compareValues(r.value, best, d.measure) < 0) {
      bestBySeries.set(key, r.value);
      records += 1;
      recordsByMonth.set(monthOf(r.day), (recordsByMonth.get(monthOf(r.day)) ?? 0) + 1);
    }
  }
  const monthRecords = [...recordsByMonth.values()];
  const doneActive = idx.activeDisciplines.filter((d) => tried.has(d.id)).length;
  const totalActive = idx.activeDisciplines.length;

  const year = today.slice(0, 4);
  const subsByYear = new Map<string, number>();
  subs.forEach((s) => subsByYear.set(s.bought.slice(0, 4), (subsByYear.get(s.bought.slice(0, 4)) ?? 0) + 1));

  const runProgress = (current: number, target: number) =>
    ({ value: Math.min(current, target), target, label: `Подряд: ${current} из ${target} мес.` });
  const thisMonthRecords = recordsByMonth.get(currentMonth) ?? 0;

  const counts: Record<AwardId, number> = {
    attend1: perfect.counts[1],
    attend3: perfect.counts[3],
    attend6: perfect.counts[6],
    attend12: perfect.counts[12],
    punctual1: punctual.counts[1],
    punctual3: punctual.counts[3],
    punctual6: punctual.counts[6],
    punctual12: punctual.counts[12],
    records3: monthRecords.filter((n) => n >= 3).length,
    records5: monthRecords.filter((n) => n >= 5).length,
    records10: monthRecords.filter((n) => n >= 10).length,
    loyal12: [...subsByYear.values()].filter((n) => n >= 12).length,
    allDisciplines: totalActive > 0 && doneActive === totalActive ? 1 : 0,
  };
  const progress: Record<AwardId, AwardState["progress"]> = {
    attend1: {
      value: cur.attended,
      target: cur.expected + upcoming,
      label: cur.expected > cur.attended ? "В этом месяце уже есть пропуск" : "В этом месяце пока без пропусков",
    },
    attend3: runProgress(perfect.current, 3),
    attend6: runProgress(perfect.current, 6),
    attend12: runProgress(perfect.current, 12),
    punctual1: {
      value: monthAttendances.filter(isOnTime).length,
      target: Math.max(monthAttendances.length + upcoming, MIN_MONTH_LESSONS),
      label: monthAttendances.some(isLate) ? "В этом месяце уже было опоздание" : "В этом месяце пока без опозданий",
    },
    punctual3: runProgress(punctual.current, 3),
    punctual6: runProgress(punctual.current, 6),
    punctual12: runProgress(punctual.current, 12),
    records3: { value: Math.min(thisMonthRecords, 3), target: 3, label: `В этом месяце: ${thisMonthRecords}` },
    records5: { value: Math.min(thisMonthRecords, 5), target: 5, label: `В этом месяце: ${thisMonthRecords}` },
    records10: { value: Math.min(thisMonthRecords, 10), target: 10, label: `В этом месяце: ${thisMonthRecords}` },
    loyal12: {
      value: Math.min(subsByYear.get(year) ?? 0, 12),
      target: 12,
      label: `В этом году: ${subsByYear.get(year) ?? 0}`,
    },
    allDisciplines: { value: doneActive, target: totalActive, label: `Пройдено ${doneActive} из ${totalActive}` },
  };

  const awards: AwardState[] = AWARDS.map((a) => ({ ...a, count: counts[a.id], progress: progress[a.id] }));

  const onTime = attendances.filter(isOnTime).length;
  const xp =
    attendances.length * XP.visit +
    onTime * XP.onTime +
    tried.size * XP.newDiscipline +
    records * XP.record +
    awards.reduce((sum, a) => sum + a.count * a.xp, 0);

  const frozen = freezes.filter((f) => f.from <= today && today <= f.to);

  return {
    studentId: student.id,
    xp,
    title: titleForXp(xp),
    awards,
    awardsEarned: awards.reduce((sum, a) => sum + a.count, 0),
    month: {
      expected: cur.expected,
      attended: cur.attended,
      upcoming,
      onTime: monthAttendances.filter(isOnTime).length,
      late: monthAttendances.filter(isLate).length,
    },
    streak,
    disciplines: { done: doneActive, total: totalActive },
    stats: { visits: attendances.length, onTime, late: attendances.filter(isLate).length, records, tried: tried.size },
    frozenUntil: frozen.length ? frozen.map((f) => f.to).sort().reverse()[0] : null,
  };
};

// ---------- Всё вместе ----------

export const buildGame = (input: GameInput) => {
  const idx = buildIndexes(input);
  const active = new Set(input.students.filter((s) => s.isActive).map((s) => s.id));
  const studentsById = new Map(input.students.map((s) => [s.id, s]));
  const boards = buildBoards(input, active);

  const profiles = new Map<number, StudentProfile>();
  const profile = (studentId: number) => {
    let p = profiles.get(studentId);
    const student = studentsById.get(studentId);
    if (!p && student) profiles.set(studentId, (p = buildProfile(input, idx, student)));
    return p ?? null;
  };

  /** Ученики групп `groupIds` (только занимающиеся). Пусто — null (все). */
  const scopeOf = (groupIds: number[]) =>
    groupIds.length
      ? new Set(input.students.filter((s) => active.has(s.id) && s.groupIds.some((g) => groupIds.includes(g))).map((s) => s.id))
      : null;

  /**
   * Общий зачёт: в каждой дисциплине ученик получает столько очков, скольких опередил, + 1.
   * Чем больше дисциплин пройдено и чем выше места — тем больше очков.
   */
  const overall = (scope: Set<number> | null) => {
    const points = new Map<number, { points: number; boards: number }>();
    for (const board of boards) {
      const rows = rankBoard(board, scope);
      for (const r of rows) {
        const cur = points.get(r.studentId) ?? { points: 0, boards: 0 };
        cur.points += rows.length - r.place + 1;
        cur.boards += 1;
        points.set(r.studentId, cur);
      }
    }
    return assignPlaces(
      [...points.entries()]
        .map(([studentId, v]) => ({ studentId, ...v }))
        .sort((a, b) => b.points - a.points || b.boards - a.boards),
      (a, b) => a.points === b.points,
    );
  };

  /** Посещаемость текущего месяца: % пришёл из должен, затем количество и пунктуальность. */
  const attendanceBoard = (scope: Set<number> | null) => {
    const rows = [...active]
      .filter((id) => !scope || scope.has(id))
      .map((id) => {
        const m = profile(id)!.month;
        const percent = m.expected ? Math.round((m.attended / m.expected) * 100) : m.attended ? 100 : 0;
        return { studentId: id, attended: m.attended, expected: m.expected, onTime: m.onTime, percent };
      })
      .filter((r) => r.expected > 0 || r.attended > 0)
      .sort((a, b) => b.percent - a.percent || b.attended - a.attended || b.onTime - a.onTime);
    return assignPlaces(rows, (a, b) => a.percent === b.percent && a.attended === b.attended);
  };

  /** Медали ученика: в скольких дисциплинах он 1/2/3 среди `scope` (если участников ≥ 2). */
  const medals = (studentId: number, scope: Set<number> | null) => {
    const res = { gold: 0, silver: 0, bronze: 0 };
    for (const board of boards) {
      const rows = rankBoard(board, scope);
      if (rows.length < 2) continue;
      const place = rows.find((r) => r.studentId === studentId)?.place;
      if (place === 1) res.gold += 1;
      else if (place === 2) res.silver += 1;
      else if (place === 3) res.bronze += 1;
    }
    return res;
  };

  return { input, boards, studentsById, active, profile, scopeOf, overall, attendanceBoard, medals };
};

export type Game = ReturnType<typeof buildGame>;
