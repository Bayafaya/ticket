import type { Metadata } from "next";
import { notFound } from "next/navigation";
import React from "react";

import { getCabinet } from "@/modules/cabinet/getCabinet";
import { getTrainingWeek } from "@/modules/cabinet/getTrainings";
import { ResultsSection } from "@/modules/cabinet/ui/ResultsSection";
import { ScheduleSection } from "@/modules/cabinet/ui/ScheduleSection";
import { SubscriptionSection } from "@/modules/cabinet/ui/SubscriptionSection";
import { TrainingsSection } from "@/modules/cabinet/ui/TrainingsSection";
import { VisitsSection } from "@/modules/cabinet/ui/VisitsSection";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ w?: string }>;
};

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  const cabinet = await getCabinet((await params).token);
  return { title: cabinet ? `${cabinet.student.fullName} — кабинет` : "Кабинет" };
};

const CabinetPage = async ({ params, searchParams }: Props) => {
  const { token } = await params;
  const { w } = await searchParams;
  const [cabinet, week] = await Promise.all([getCabinet(token), getTrainingWeek(token, w)]);
  if (!cabinet || !week) notFound();

  const { student, groups, subscription, series, visits } = cabinet;

  return (
    <main className="cab">
      <header className="cab-header">
        <div className="cab-eyebrow">Личный кабинет</div>
        <h1 className="cab-name">{student.fullName}</h1>
        {groups.length > 0 && (
          <div className="cab-chips">
            {groups.map((g) => (
              <span key={g.id} className="cab-chip">
                {g.name}
              </span>
            ))}
          </div>
        )}
      </header>

      <nav className="cab-nav" aria-label="Разделы">
        <a href="#subscription">Абонемент</a>
        <a href="#trainings">Тренировки</a>
        <a href="#results">Результаты</a>
        <a href="#schedule">Расписание</a>
        <a href="#visits">Посещения</a>
      </nav>

      <SubscriptionSection data={subscription} />
      <TrainingsSection token={token} week={week} />
      <ResultsSection series={series} />
      <ScheduleSection groups={groups} />
      <VisitsSection visits={visits} />

      <footer className="cab-footer">
        Это ваша личная ссылка — не пересылайте её посторонним.
      </footer>
    </main>
  );
};

export default CabinetPage;
