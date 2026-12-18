"use client";

import { useRowLabel } from "@payloadcms/ui";
import React from "react";

import { formatDay } from "../lib/crm";

type Row = { course?: string | null; gender?: string | null; validFrom?: string | null };

/** Заголовок строки таблицы базовых времён: «25 м · мужчины · с 01.09.2026». */
export const WaTableRowLabel = () => {
  const { data, rowNumber } = useRowLabel<Row>();
  if (!data?.course || !data?.gender) return <span>Новая таблица {(rowNumber ?? 0) + 1}</span>;
  return (
    <span>
      {data.course} м · {data.gender === "female" ? "женщины" : "мужчины"}
      {data.validFrom ? ` · с ${formatDay(data.validFrom)}` : ""}
    </span>
  );
};
