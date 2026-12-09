import React from "react";

import { SUBSCRIPTION_STATUS_LABELS } from "@/modules/admin/lib/crm";

import { plural, shortDate } from "../format";
import type { Cabinet } from "../getCabinet";

type Sub = NonNullable<Cabinet["subscription"]["active"]>;

const SESSIONS: [string, string, string] = ["занятие", "занятия", "занятий"];
const DAYS: [string, string, string] = ["день", "дня", "дней"];
const ADJUSTMENT_LABELS: Record<string, string> = {
  freeze: "❄️ Заморозка",
  extend: "📆 Продление",
  bonus: "🎁 Бонусные занятия",
};

const ActiveSubscription = ({ sub }: { sub: Sub }) => {
  const percentLeft = sub.total ? Math.round((sub.left / sub.total) * 100) : 0;
  const daysLeft = sub.daysLeft ?? 0;

  let alert: React.ReactNode = null;
  if (sub.left <= 2 || daysLeft <= 3) {
    alert = (
      <div className="cab-alert cab-alert--warn">
        Абонемент скоро закончится — продлите его у тренера
      </div>
    );
  }

  return (
    <>
      <div className="cab-big">
        <span className="cab-big-num">{sub.left}</span>
        <span className="cab-big-label">
          из {sub.total} {plural(sub.total, SESSIONS)} осталось
        </span>
      </div>
      <div className="cab-progress" aria-hidden>
        <div style={{ width: `${percentLeft}%` }} />
      </div>
      <div className="cab-muted">
        Действует до {shortDate(sub.endDate)}
        {daysLeft >= 0 && (
          <>
            {" "}
            · {daysLeft === 0 ? "последний день" : `ещё ${daysLeft} ${plural(daysLeft, DAYS)}`}
          </>
        )}
      </div>
      {alert}
      {sub.adjustments.length > 0 && (
        <ul className="cab-list cab-adjustments">
          {sub.adjustments.map((a) => (
            <li key={a.id}>
              <div>
                <div>{ADJUSTMENT_LABELS[a.kind] ?? a.kind}</div>
                <div className="cab-muted">
                  с {shortDate(a.date)}
                  {a.note ? ` · ${a.note}` : ""}
                </div>
              </div>
              <span className="cab-right cab-num cab-good">
                {a.kind === "bonus"
                  ? `+${a.sessions} ${plural(a.sessions ?? 0, SESSIONS)}`
                  : `+${a.days} ${plural(a.days ?? 0, DAYS)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export const SubscriptionSection = ({ data }: { data: Cabinet["subscription"] }) => {
  const { active, upcoming, history } = data;

  return (
    <section className="cab-card" id="subscription">
      <h2>Абонемент</h2>

      {active ? (
        <ActiveSubscription sub={active} />
      ) : (
        <div className="cab-alert cab-alert--bad" style={{ marginTop: 0 }}>
          Нет действующего абонемента. Обратитесь к тренеру.
        </div>
      )}

      {upcoming.map((s) => (
        <div key={s.id} className="cab-alert cab-alert--info">
          Следующий: {s.total} {plural(s.total, SESSIONS)} с {shortDate(s.startDate)} по{" "}
          {shortDate(s.endDate)}
        </div>
      ))}

      {history.length > 0 && (
        <details className="cab-details">
          <summary>История абонементов ({history.length})</summary>
          <ul className="cab-list">
            {history.map((s) => (
              <li key={s.id}>
                <div>
                  <div className="cab-num">
                    {shortDate(s.startDate)} — {shortDate(s.endDate)}
                  </div>
                  <div className="cab-muted">{SUBSCRIPTION_STATUS_LABELS[s.status]}</div>
                </div>
                <div className="cab-right cab-num">
                  {s.used} из {s.total}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};
