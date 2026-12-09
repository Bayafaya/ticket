import { RichText } from "@payloadcms/richtext-lexical/react";
import React from "react";

import { shortDate } from "../format";
import type { Profile } from "../getProfile";

/* eslint-disable @typescript-eslint/no-explicit-any */

export const NewsSection = ({ news }: { news: Profile["news"] }) =>
  news.length ? (
    <section className="cab-card cab-news" id="news">
      {news.map((n) => (
        <article key={n.id}>
          <div className="cab-news-title">
            📢 {n.title}
            <small className="cab-muted"> · {shortDate(n.date)}</small>
          </div>
          {n.body && (
            <div className="cab-plan">
              <RichText data={n.body as any} />
            </div>
          )}
        </article>
      ))}
    </section>
  ) : null;

export const TasksSection = ({ tasks }: { tasks: Profile["tasks"] }) => (
  <section className="cab-card" id="tasks">
    <h2>Задания</h2>
    {tasks.length === 0 ? (
      <p className="cab-empty">Сейчас заданий нет.</p>
    ) : (
      tasks.map((t) => (
        <article key={t.id} className="cab-task">
          <div className="cab-card-head" style={{ marginBottom: 6 }}>
            <b>🎯 {t.title}</b>
            {t.done === true && <span className="cab-badge cab-badge--good">Выполнено ✓</span>}
            {t.done === false && <span className="cab-badge cab-badge--warn">Не выполнено</span>}
          </div>
          {(t.discipline || t.until) && (
            <div className="cab-muted">
              {t.discipline && <>Дисциплина: {t.discipline}</>}
              {t.discipline && t.until && " · "}
              {t.until && <>до {shortDate(t.until)}</>}
            </div>
          )}
          {t.body && (
            <div className="cab-plan" style={{ marginTop: 8 }}>
              <RichText data={t.body as any} />
            </div>
          )}
        </article>
      ))
    )}
  </section>
);
