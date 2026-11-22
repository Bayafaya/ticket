import Link from "next/link";
import React from "react";

import { formatDayKey } from "../format";
import type { TrainingWeek } from "../getTrainings";

const dayLabel = (key: string) => formatDayKey(key, { day: "numeric", month: "short" });

type Props = { token: string; week: TrainingWeek };

export const TrainingsSection = ({ token, week }: Props) => {
  const base = `/s/${token}`;
  const dayHref = (key: string) => `${base}/day/${key}`;

  return (
    <section className="cab-card" id="trainings">
      <div className="cab-card-head">
        <h2>Тренировки</h2>
        {!week.isCurrentWeek && (
          <Link href={`${base}#trainings`} className="cab-link" scroll={false}>
            Сегодня
          </Link>
        )}
      </div>

      <div className="cab-weeknav">
        <Link href={`${base}?w=${week.prevWeek}#trainings`} aria-label="Предыдущая неделя" scroll={false}>
          ‹
        </Link>
        <span>
          {dayLabel(week.monday)} — {dayLabel(week.sunday)}
        </span>
        <Link href={`${base}?w=${week.nextWeek}#trainings`} aria-label="Следующая неделя" scroll={false}>
          ›
        </Link>
      </div>

      <div className="cab-week">
        {week.days.map((d) => {
          const cls = [
            "cab-day",
            d.isToday && "cab-day--today",
            d.hasPlan && "cab-day--plan",
            !d.hasPlan && d.scheduled && "cab-day--scheduled",
          ]
            .filter(Boolean)
            .join(" ");
          const inner = (
            <>
              <small>{d.weekday}</small>
              <b>{d.dayNum}</b>
              <i aria-hidden>{d.attended ? "✓" : d.hasPlan || d.scheduled ? "•" : ""}</i>
            </>
          );
          return d.hasPlan ? (
            <Link key={d.key} href={dayHref(d.key)} className={cls} aria-label={`План на ${d.key}`}>
              {inner}
            </Link>
          ) : (
            <div key={d.key} className={cls}>
              {inner}
            </div>
          );
        })}
      </div>

      {week.lessons.length === 0 ? (
        <p className="cab-empty">На этой неделе планов тренировок пока нет.</p>
      ) : (
        <ul className="cab-list cab-list--links">
          {week.lessons.map((l) => (
            <li key={l.id}>
              <Link href={dayHref(l.day)}>
                <div>
                  <div>
                    <span className="cab-capitalize">{formatDayKey(l.day, { weekday: "short", day: "numeric", month: "short" })}</span>
                    {l.time && <span className="cab-muted"> · {l.time}</span>}
                  </div>
                  <div className="cab-muted">
                    {l.groupName}
                    {l.volume ? ` · ${l.volume} м` : ""}
                    {l.attended ? " · вы были ✓" : ""}
                  </div>
                </div>
                <span className="cab-right cab-chevron">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
