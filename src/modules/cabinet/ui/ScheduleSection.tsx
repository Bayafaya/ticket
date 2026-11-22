import React from "react";

import type { Cabinet } from "../getCabinet";

export const ScheduleSection = ({ groups }: { groups: Cabinet["groups"] }) => (
  <section className="cab-card" id="schedule">
    <h2>Расписание</h2>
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
  </section>
);
