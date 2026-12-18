import type { UIFieldServerProps } from "payload";
import React from "react";

import { WaCalculator } from "./WaCalculator";
import { toDayKey } from "../lib/crm";
import { loadWaTables } from "../lib/waPointsData";

const MUTED = "var(--theme-elevation-500)";

/** Калькулятор очков вверху глобала «Очки World Aquatics» (по сохранённым таблицам). */
export const WaCalculatorField = async ({ payload, req }: UIFieldServerProps) => {
  const tables = await loadWaTables(payload, req);
  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ marginBottom: 4 }}>Калькулятор очков</h3>
      <p style={{ color: MUTED, marginTop: 0, marginBottom: 12 }}>
        Очки у результатов учеников проставляются сами — колонка «Очки WA» в списке результатов
        (по ней можно сортировать). Ученики видят их в кабинете, там же есть этот калькулятор.
      </p>
      <WaCalculator tables={tables} today={toDayKey(new Date())} className="wa-calc--admin" />
    </div>
  );
};
