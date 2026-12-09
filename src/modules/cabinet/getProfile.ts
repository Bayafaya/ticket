import "server-only";

import { cache } from "react";

import { relId, toDayKey } from "@/modules/admin/lib/crm";
import { sportRankLabel, TITLES } from "@/modules/admin/lib/game";
import { loadGame } from "@/modules/admin/lib/gameData";
import { lexicalHasContent } from "@/modules/admin/lib/richText";
import { formatResultWithUnit, isSwimStroke, STROKE_OPTIONS, STROKE_TAB } from "@/modules/admin/lib/swim";

import { getStudentByToken } from "./getCabinet";

export type RatingRow = { id: number; text: string; value: number };
export type RatingDiscipline = {
  id: number;
  section: string;
  chip: string;
  name: string;
  pools: { pool: string | null; rows: RatingRow[] }[];
};
export type RatingData = {
  me: number;
  /** Ученики моих групп; null — я не в группе (показываем только «Все»). */
  groupMembers: number[] | null;
  people: Record<number, { name: string; emoji: string; color: string }>;
  sections: { value: string; label: string }[];
  disciplines: RatingDiscipline[];
  overall: Record<"group" | "all", { id: number; points: number; boards: number; place: number }[]>;
  attendance: Record<
    "group" | "all",
    { id: number; attended: number; expected: number; percent: number; place: number }[]
  >;
};

type RichTextValue = Record<string, unknown> | null;

/**
 * Игровой профиль ученика: звание, награды, рейтинги, задания, объявления, информация.
 * В UI уходят только имена (как в рейтинге) и результаты других учеников — без телефонов и заметок.
 */
export const getProfile = cache(async (token: string) => {
  const found = await getStudentByToken(token);
  if (!found) return null;
  const { payload, student, groupIds } = found;
  const today = toDayKey(new Date());

  const [game, announcements, info] = await Promise.all([
    loadGame(payload),
    payload.find({
      collection: "announcements",
      where: {
        or: [
          { audience: { equals: "all" } },
          ...(groupIds.length
            ? [{ and: [{ audience: { equals: "groups" } }, { groups: { in: groupIds } }] }]
            : []),
          { and: [{ audience: { equals: "students" } }, { students: { in: [student.id] } }] },
        ],
      },
      sort: "-publishAt",
      depth: 0,
      limit: 50,
      select: { kind: true, title: true, body: true, publishAt: true, until: true, distance: true },
    }),
    payload.findGlobal({ slug: "club-info", depth: 0 }).catch(() => null),
  ]);

  const profile = game.profile(student.id)!;
  const groupScope = game.scopeOf(groupIds);

  // Люди в рейтинге: имя + эмодзи и цвет звания
  const people: RatingData["people"] = {};
  const person = (id: number) => {
    if (people[id]) return;
    const s = game.studentsById.get(id);
    const t = game.profile(id)?.title ?? { emoji: TITLES[0].emoji, color: TITLES[0].color };
    people[id] = { name: s?.name ?? "—", emoji: t.emoji, color: t.color };
  };

  const disciplines = game.input.disciplines
    .filter((d) => d.isActive)
    .sort(
      (a, b) =>
        STROKE_OPTIONS.findIndex((o) => o.value === a.stroke) -
          STROKE_OPTIONS.findIndex((o) => o.value === b.stroke) ||
        (a.length ?? 0) - (b.length ?? 0) ||
        a.name.localeCompare(b.name),
    )
    .map((d) => ({
      id: d.id,
      section: d.stroke,
      chip: isSwimStroke(d.stroke) && !d.title && d.length ? `${d.length} м` : d.name,
      name: d.name,
      pools: game.boards
        .filter((b) => b.discipline.id === d.id)
        .sort((a, b) => (a.pool ?? "").localeCompare(b.pool ?? ""))
        .map((b) => ({
          pool: b.pool,
          rows: b.rows.map((r) => {
            person(r.studentId);
            return { id: r.studentId, value: r.value, text: formatResultWithUnit(r.value, d.measure) };
          }),
        })),
    }));

  const pick = <T extends { studentId: number }>(rows: T[]) =>
    rows.map(({ studentId, ...rest }) => {
      person(studentId);
      return { id: studentId, ...rest };
    });

  const overallAll = game.overall(null);
  const overallGroup = groupScope ? game.overall(groupScope) : [];
  const rating: RatingData = {
    me: student.id,
    groupMembers: groupScope ? [...groupScope] : null,
    people,
    sections: STROKE_OPTIONS.filter((o) => disciplines.some((d) => d.section === o.value)).map(
      (o) => ({ value: o.value, label: STROKE_TAB[o.value] ?? o.label }),
    ),
    disciplines,
    overall: { all: pick(overallAll), group: pick(overallGroup) },
    attendance: {
      all: pick(game.attendanceBoard(null)),
      group: groupScope ? pick(game.attendanceBoard(groupScope)) : [],
    },
  };
  person(student.id);

  const myOverall = (groupScope ? overallGroup : overallAll).find((r) => r.studentId === student.id);
  const scopeSize = groupScope ? overallGroup.length : overallAll.length;

  // Задания: выполнено, если есть результат в дисциплине с даты публикации
  const myResults = game.input.results.filter((r) => r.studentId === student.id);
  const visible = announcements.docs.filter(
    (a) => toDayKey(a.publishAt) <= today && (!a.until || toDayKey(a.until) >= today),
  );
  const tasks = visible
    .filter((a) => a.kind === "task")
    .map((a) => {
      const distanceId = relId(a.distance);
      const from = toDayKey(a.publishAt);
      return {
        id: a.id,
        title: a.title,
        body: lexicalHasContent(a.body) ? (a.body as RichTextValue) : null,
        until: a.until ?? null,
        discipline: distanceId ? (game.input.disciplines.find((d) => d.id === distanceId)?.name ?? null) : null,
        done: distanceId
          ? myResults.some((r) => r.disciplineId === distanceId && r.day >= from)
          : null,
      };
    });
  const news = visible
    .filter((a) => a.kind !== "task")
    .map((a) => ({
      id: a.id,
      title: a.title,
      date: a.publishAt,
      body: lexicalHasContent(a.body) ? (a.body as RichTextValue) : null,
    }));

  const infoBlock = (title: string, value: unknown) =>
    lexicalHasContent(value) ? { title, body: value as RichTextValue } : null;

  return {
    hasPhoto: Boolean(relId(student.photo)),
    sportRank: sportRankLabel(student.sportRank),
    profile,
    medals: game.medals(student.id, groupScope),
    rank: myOverall ? { place: myOverall.place, of: scopeSize, inGroup: Boolean(groupScope) } : null,
    rating,
    tasks,
    news,
    info: [
      infoBlock("Правила", info?.rules),
      infoBlock("Соревнования", info?.competitions),
      infoBlock("Календарный план", info?.calendar),
      infoBlock("Контакты", info?.contacts),
    ].filter((b): b is NonNullable<typeof b> => b !== null),
  };
});

export type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;
