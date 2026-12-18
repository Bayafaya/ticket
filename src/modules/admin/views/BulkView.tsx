import type { AdminViewServerProps } from "payload";
import React from "react";

import { AdminPage } from "./AdminPage";
import { BulkClient } from "./BulkClient";
import { isAdminUser, NO_RIGHTS_MESSAGE } from "../lib/access";

export const BulkView = (props: AdminViewServerProps) => (
  <AdminPage
    {...props}
    title="Массовые действия"
    path="/admin/bulk"
    description="Продлить абонементы, начислить бонусные занятия или заморозить — всем, группе или отдельным ученикам. Меняется действующий абонемент каждого ученика."
  >
    {async (req) => {
      if (!isAdminUser(req.user)) {
        return <p style={{ color: "var(--theme-error-500)" }}>{NO_RIGHTS_MESSAGE}.</p>;
      }
      const [groups, students] = await Promise.all([
        req.payload.find({
          collection: "groups",
          where: { isActive: { not_equals: false } },
          sort: "name",
          depth: 0,
          pagination: false,
          req,
          select: { name: true },
        }),
        req.payload.find({
          collection: "students",
          where: { isActive: { not_equals: false } },
          sort: "fullName",
          depth: 0,
          pagination: false,
          req,
          select: { fullName: true },
          context: { skipSubscriptionInfo: true },
        }),
      ]);
      return (
        <BulkClient
          groups={groups.docs.map((g) => ({ id: g.id, name: g.name }))}
          students={students.docs.map((s) => ({ id: s.id, name: s.fullName }))}
        />
      );
    }}
  </AdminPage>
);
