import { RichText } from "@payloadcms/richtext-lexical/react";
import React from "react";

import type { Cabinet } from "../getCabinet";
import type { Profile } from "../getProfile";

type Props = { groups: Cabinet["groups"]; info: Profile["info"] };

/** Расписание групп + правила, соревнования, календарный план, контакты. */
export const InfoSection = ({ groups, info }: Props) => (
  <section className="cab-card" id="info">
    <h2>Инфо</h2>

    <div className="cab-info-label">Расписание</div>
    {groups.length === 0 ? (
      <p className="cab-empty">Вы пока не записаны в группу.</p>
    ) : (
      groups.map((g) => (
        <div key={g.id} className="cab-group">
          <div className="cab-group-name">{g.name}</div>
          {g.schedule.length ? (
            <div className="cab-slots">
              {g.schedule.map((s, i) => (
                <div key={i} className="cab-slot">
                  <b>{s.day}</b>
                  <span>{s.time}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="cab-empty">Расписание уточняйте у тренера.</p>
          )}
        </div>
      ))
    )}

    {info.map((block) => (
      <details key={block.title} className="cab-details">
        <summary>{block.title}</summary>
        <div className="cab-plan">
          {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
          <RichText data={block.body as any} />
        </div>
      </details>
    ))}
  </section>
);
