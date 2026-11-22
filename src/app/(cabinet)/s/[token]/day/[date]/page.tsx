import { RichText } from "@payloadcms/richtext-lexical/react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import React from "react";

import { formatDayKey as fmt } from "@/modules/cabinet/format";
import { getTrainingDay } from "@/modules/cabinet/getTrainings";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string; date: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const { date } = await params;
  return { title: `План тренировки — ${date}` };
};

const TrainingDayPage = async ({ params }: Props) => {
  const { token, date } = await params;
  const data = await getTrainingDay(token, date);
  if (!data) notFound();

  const base = `/s/${token}`;
  const withPlan = data.lessons.filter((l) => l.hasPlan);
  const title = fmt(date, { weekday: "long", day: "numeric", month: "long" });

  return (
    <main className="cab">
      <nav className="cab-back">
        <Link href={`${base}?w=${date}#trainings`}>‹ Назад в кабинет</Link>
      </nav>

      <header className="cab-header">
        <div className="cab-eyebrow">План тренировки</div>
        <h1 className="cab-name cab-capitalize">{title}</h1>
      </header>

      {withPlan.length === 0 ? (
        <section className="cab-card">
          <p className="cab-empty">На этот день плана тренировки нет.</p>
        </section>
      ) : (
        withPlan.map((l) => (
          <section key={l.id} className="cab-card">
            <div className="cab-card-head">
              <h2>{l.groupName}</h2>
              {l.attended && <span className="cab-badge cab-badge--good">Вы были ✓</span>}
            </div>
            {(l.time || l.volume) && (
              <div className="cab-chips" style={{ marginBottom: 12 }}>
                {l.time && <span className="cab-chip">🕒 {l.time}</span>}
                {l.volume ? <span className="cab-chip">🏊 {l.volume} м</span> : null}
              </div>
            )}
            {l.plan && (
              <div className="cab-plan">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                <RichText data={l.plan as any} />
              </div>
            )}
          </section>
        ))
      )}

      <nav className="cab-daynav">
        {data.prevDay ? (
          <Link href={`${base}/day/${data.prevDay}`}>‹ {fmt(data.prevDay, { day: "numeric", month: "short" })}</Link>
        ) : (
          <span />
        )}
        {data.nextDay ? (
          <Link href={`${base}/day/${data.nextDay}`}>{fmt(data.nextDay, { day: "numeric", month: "short" })} ›</Link>
        ) : (
          <span />
        )}
      </nav>
    </main>
  );
};

export default TrainingDayPage;
