import React from "react";

import { shortDateWithWeekday } from "../format";
import type { Cabinet } from "../getCabinet";

export const VisitsSection = ({ visits }: { visits: Cabinet["visits"] }) => (
  <section className="cab-card" id="visits">
    <h2>Посещения</h2>
    <div className="cab-stats">
      <div className="cab-stat">
        <b>{visits.thisMonth}</b>
        <span>в этом месяце</span>
      </div>
      <div className="cab-stat">
        <b>{visits.total}</b>
        <span>всего</span>
      </div>
    </div>

    {visits.recent.length === 0 ? (
      <p className="cab-empty">Посещений пока нет.</p>
    ) : (
      <ul className="cab-list">
        {visits.recent.map((v) => (
          <li key={v.id}>
            <div>
              <div>{shortDateWithWeekday(v.date)}</div>
              {v.arrived && (
                <div className={v.late ? "cab-warn-text" : "cab-muted"}>
                  пришёл в {v.arrived}
                  {v.late ? ` · опоздание ${v.late} мин` : " · вовремя ✓"}
                </div>
              )}
            </div>
            {v.group && <span className="cab-right cab-muted">{v.group}</span>}
          </li>
        ))}
      </ul>
    )}
    {visits.total > visits.recent.length && (
      <p className="cab-muted" style={{ margin: "8px 0 0" }}>
        Показаны последние {visits.recent.length}
      </p>
    )}
  </section>
);
