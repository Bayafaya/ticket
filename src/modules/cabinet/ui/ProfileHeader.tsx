import React from "react";

import { toDayKey } from "@/modules/admin/lib/crm";

import { plural, shortDate } from "../format";
import type { Cabinet } from "../getCabinet";
import type { Profile } from "../getProfile";

const TRAININGS: [string, string, string] = ["тренировка", "тренировки", "тренировок"];
const MAX_SEGMENTS = 24;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

const MONTHS_IN = [
  "январе", "феврале", "марте", "апреле", "мае", "июне",
  "июле", "августе", "сентябре", "октябре", "ноябре", "декабре",
];
const thisMonthIn = () => MONTHS_IN[Number(toDayKey(new Date()).slice(5, 7)) - 1];

/** Шкала посещений месяца: ✓ пришёл, ✕ пропустил, ○ ещё будет. */
const AttendanceScale = ({ month }: { month: Profile["profile"]["month"] }) => {
  const missed = Math.max(month.expected - month.attended, 0);
  const total = month.attended + missed + month.upcoming;
  const segments =
    total <= MAX_SEGMENTS
      ? [
        ...Array(month.attended).fill("good"),
        ...Array(missed).fill("bad"),
        ...Array(month.upcoming).fill("next"),
      ]
      : null;

  return (
    <div className="cab-scale">
      <div className="cab-scale-head">
        <span>Посещения в {thisMonthIn()}</span>
        <b>
          {month.attended} из {month.attended + missed + month.upcoming}
        </b>
      </div>
      {segments ? (
        <div className="cab-segments" aria-hidden>
          {segments.map((kind, i) => (
            <i key={i} className={`cab-seg cab-seg--${kind}`} />
          ))}
        </div>
      ) : (
        <div className="cab-progress" aria-hidden>
          <div style={{ width: `${total ? (month.attended / total) * 100 : 0}%` }} />
        </div>
      )}
      <div className="cab-muted">
        {missed > 0
          ? `Пропущено: ${missed} · `
          : month.attended > 0
            ? "Без пропусков 💪 · "
            : ""}
        {month.upcoming > 0
          ? `впереди ещё ${month.upcoming} ${plural(month.upcoming, TRAININGS)}`
          : "месяц закончен"}
        {month.late > 0 && ` · опозданий: ${month.late}`}
      </div>
    </div>
  );
};

type Props = {
  token: string;
  student: Cabinet["student"];
  groups: Cabinet["groups"];
  data: Profile;
};

export const ProfileHeader = ({ token, student, groups, data }: Props) => {
  const { profile, medals, rank, sportRank, hasPhoto } = data;
  const { title } = profile;
  const earned = profile.awards.filter((a) => a.count > 0);
  const allDone = profile.disciplines.total > 0 && profile.disciplines.done === profile.disciplines.total;

  return (
    <header className="cab-profile" style={{ "--tier": title.color } as React.CSSProperties}>
      <div className="cab-profile-top">
        <div className={`cab-avatar${allDone ? " cab-avatar--gold" : ""}`}>
          {hasPhoto ? (
            <span className="cab-avatar-photo" style={{ backgroundImage: `url(/s/${token}/photo)` }} />
          ) : (
            <span>{initials(student.fullName)}</span>
          )}
          <em aria-hidden>{title.emoji}</em>
        </div>
        <div className="cab-profile-info">
          <h1 className="cab-name">{student.fullName}</h1>
          <div className="cab-title">
            {title.emoji} {title.name}
            <small> · {profile.xp} опыта</small>
          </div>
          <div className="cab-chips">
            {groups.map((g) => (
              <span key={g.id} className="cab-chip">
                {g.name}
              </span>
            ))}
            {sportRank && <span className="cab-chip cab-chip--rank">{sportRank}</span>}
          </div>
        </div>
      </div>

      <div className="cab-xp">
        <div className="cab-xp-bar">
          <div style={{ width: `${Math.round(title.progress * 100)}%` }} />
        </div>
        <div className="cab-muted">
          {title.nextXp !== null
            ? `До звания «${title.nextName}» — ${title.nextXp - profile.xp} опыта`
            : "Высшее звание! 🔱"}
        </div>
      </div>

      {profile.frozenUntil && (
        <div className="cab-alert cab-alert--info">
          ❄️ Абонемент заморожен до {shortDate(`${profile.frozenUntil}T12:00:00Z`)}
        </div>
      )}

      <div className="cab-tiles">
        <a className="cab-tile" href="#rating">
          <b>{rank ? `#${rank.place}` : "—"}</b>
          <span>{rank ? `общий зачёт ${rank.inGroup ? "в группе" : ""} из ${rank.of}` : "нет результатов"}</span>
        </a>
        <a className="cab-tile" href="#visits">
          <b>🔥 {profile.streak}</b>
          <span>{plural(profile.streak, TRAININGS)} подряд</span>
        </a>
        <a className="cab-tile" href="#rating">
          <b>
            {profile.disciplines.done}/{profile.disciplines.total}
          </b>
          <span>дисциплин пройдено</span>
        </a>
      </div>

      {(medals.gold > 0 || medals.silver > 0 || medals.bronze > 0) && (
        <div className="cab-medals">
          {medals.gold > 0 && <span>🥇 {medals.gold}</span>}
          {medals.silver > 0 && <span>🥈 {medals.silver}</span>}
          {medals.bronze > 0 && <span>🥉 {medals.bronze}</span>}
          <small>места в дисциплинах{rank?.inGroup ? " в группе" : ""}</small>
        </div>
      )}

      <AttendanceScale month={profile.month} />

      <a className="cab-awards-strip" href="#awards">
        {earned.length ? (
          earned.map((a) => (
            <span key={a.id} className="cab-award-mini" title={a.name}>
              {a.emoji}
              {a.count > 1 && <sup>{a.count}</sup>}
            </span>
          ))
        ) : (
          <span className="cab-muted">Наград пока нет — посмотри, как их получить</span>
        )}
        <span className="cab-chevron">›</span>
      </a>
    </header>
  );
};
