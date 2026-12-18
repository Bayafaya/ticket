import type { Metadata } from "next";
import { notFound } from "next/navigation";
import React from "react";

import { getCabinet } from "@/modules/cabinet/getCabinet";
import { getProfile } from "@/modules/cabinet/getProfile";
import { getTrainingWeek } from "@/modules/cabinet/getTrainings";
import { AwardsSection } from "@/modules/cabinet/ui/AwardsSection";
import { InfoSection } from "@/modules/cabinet/ui/InfoSection";
import { ProfileHeader } from "@/modules/cabinet/ui/ProfileHeader";
import { RatingSection } from "@/modules/cabinet/ui/RatingSection";
import { ResultsSection } from "@/modules/cabinet/ui/ResultsSection";
import { GraceBanner, SubscriptionSection } from "@/modules/cabinet/ui/SubscriptionSection";
import { NewsSection, TasksSection } from "@/modules/cabinet/ui/TasksSection";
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
  const [cabinet, week, profile] = await Promise.all([
    getCabinet(token),
    getTrainingWeek(token, w),
    getProfile(token),
  ]);
  if (!cabinet || !week || !profile) notFound();

  const { student, groups, subscription, series, visits } = cabinet;

  return (
    <main className="cab" style={{ "--tier": profile.profile.title.color } as React.CSSProperties}>
      <ProfileHeader token={token} student={student} groups={groups} data={profile} />

      <GraceBanner sub={subscription.active} />

      <NewsSection news={profile.news} />

      <nav className="cab-nav" aria-label="Разделы">
        <a href="#rating">Рейтинг</a>
        <a href="#awards">Награды</a>
        {profile.tasks.length > 0 && <a href="#tasks">Задания</a>}
        <a href="#trainings">Тренировки</a>
        <a href="#results">Результаты</a>
        <a href="#subscription">Абонемент</a>
        <a href="#visits">Посещения</a>
        <a href="#info">Инфо</a>
      </nav>

      <RatingSection data={profile.rating} />
      <AwardsSection profile={profile.profile} />
      {profile.tasks.length > 0 && <TasksSection tasks={profile.tasks} />}
      <TrainingsSection token={token} week={week} />
      <ResultsSection token={token} series={series} form={cabinet.resultForm} />
      <SubscriptionSection data={subscription} />
      <VisitsSection visits={visits} />
      <InfoSection groups={groups} info={profile.info} />

      <footer className="cab-footer">
        Это ваша личная ссылка — не пересылайте её посторонним.
      </footer>
    </main>
  );
};

export default CabinetPage;
