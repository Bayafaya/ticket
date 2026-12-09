import type { GlobalConfig } from "payload";

import { simpleEditor } from "../collections/Announcements";

/** Раздел «Инфо» в кабинете ученика. */
export const ClubInfoGlobal: GlobalConfig = {
  slug: "club-info",
  label: "Информация для учеников",
  admin: {
    group: "Настройки",
    description: "Показывается в личном кабинете в разделе «Инфо». Пустые вкладки не показываются.",
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "Правила",
          fields: [{ name: "rules", type: "richText", label: "Правила секции", editor: simpleEditor }],
        },
        {
          label: "Соревнования",
          fields: [
            {
              name: "competitions",
              type: "richText",
              label: "Информация по соревнованиям",
              editor: simpleEditor,
            },
          ],
        },
        {
          label: "Календарный план",
          fields: [
            {
              name: "calendar",
              type: "richText",
              label: "Календарный план соревнований и сборов",
              editor: simpleEditor,
            },
          ],
        },
        {
          label: "Контакты",
          fields: [{ name: "contacts", type: "richText", label: "Контакты", editor: simpleEditor }],
        },
      ],
    },
  ],
};
