import type { GlobalConfig } from "payload";

export const DEFAULT_CLUB_SETTINGS = {
  lateGraceMinutes: 0,
  presenceMinutes: 90,
  studentResultsAutoApprove: false,
};

export const ClubSettingsGlobal: GlobalConfig = {
  slug: "club-settings",
  label: "Настройки секции",
  admin: { group: "Настройки" },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "lateGraceMinutes",
          type: "number",
          label: "Опоздание засчитывается после, мин",
          min: 0,
          defaultValue: DEFAULT_CLUB_SETTINGS.lateGraceMinutes,
          admin: {
            description:
              "0 — пришёл позже начала занятия хотя бы на минуту = опоздал. 5 — даётся 5 минут.",
          },
        },
        {
          name: "presenceMinutes",
          type: "number",
          label: "«Сейчас на тренировке», мин",
          min: 15,
          defaultValue: DEFAULT_CLUB_SETTINGS.presenceMinutes,
          admin: {
            description: "Сколько минут после отметки на ресепшене ученик считается в бассейне.",
          },
        },
      ],
    },
    {
      name: "studentResultsAutoApprove",
      type: "checkbox",
      label: "Результаты, введённые учениками, — сразу в рейтинг, без проверки",
      defaultValue: DEFAULT_CLUB_SETTINGS.studentResultsAutoApprove,
      admin: {
        description:
          "Выключено: результат из кабинета ждёт, пока тренер отметит «Проверен» " +
          "(меню «Работа → Проверка результатов»). Включено: сразу в рейтинг и награды.",
      },
    },
  ],
};
