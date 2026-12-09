import React from "react";

import { TITLES, XP } from "@/modules/admin/lib/game";

import type { Profile } from "../getProfile";

export const AwardsSection = ({ profile }: { profile: Profile["profile"] }) => {
  const { awards, title, xp, stats } = profile;

  return (
    <section className="cab-card" id="awards">
      <h2>Награды</h2>
      <div className="cab-awards">
        {awards.map((a) => {
          const p = a.progress;
          const percent = p && p.target ? Math.round((p.value / p.target) * 100) : 0;
          return (
            <div key={a.id} className={`cab-award${a.count ? " cab-award--earned" : ""}`}>
              <div className="cab-award-icon">
                {a.emoji}
                {a.count > 0 && <sup>×{a.count}</sup>}
              </div>
              <div className="cab-award-name">{a.name}</div>
              <div className="cab-award-hint">{a.hint}</div>
              {p && p.target > 0 && (
                <>
                  <div className="cab-progress cab-progress--thin" aria-hidden>
                    <div style={{ width: `${percent}%` }} />
                  </div>
                  <div className="cab-award-hint">{p.label}</div>
                </>
              )}
              <div className="cab-award-xp">+{a.xp} опыта</div>
            </div>
          );
        })}
      </div>

      <details className="cab-details">
        <summary>Звания и опыт</summary>
        <ul className="cab-list">
          {TITLES.map((t, i) => (
            <li key={t.name} className={i === title.index ? "cab-board-me" : undefined}>
              <span className="cab-person">
                <i style={{ background: t.color }}>{t.emoji}</i>
                <span>{t.name}</span>
              </span>
              <span className="cab-right cab-muted">от {t.minXp}</span>
            </li>
          ))}
        </ul>
        <p className="cab-muted">
          У тебя {xp} опыта. Опыт дают: тренировка +{XP.visit}, пришёл вовремя +{XP.onTime}, новая
          дисциплина +{XP.newDiscipline}, личный рекорд +{XP.record}, награды — как указано на них.
        </p>
        <p className="cab-muted">
          Всего: {stats.visits} тренировок, вовремя {stats.onTime}, рекордов {stats.records},
          дисциплин {stats.tried}.
        </p>
      </details>
    </section>
  );
};
