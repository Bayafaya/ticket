"use client";

import { Link, NavGroup, useAuth } from "@payloadcms/ui";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";

import { isAdminUser } from "../lib/access";

/** Список результатов с фильтром «не проверен» (формат where, как его строит фильтр Payload). */
export const PENDING_RESULTS_HREF =
  "/admin/collections/results?where[or][0][and][0][approved][equals]=false";

/** Сколько результатов, введённых учениками, ждут проверки (обновляется при переходах по админке). */
const usePendingResults = (pathname: string) => {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/results/count?where[approved][equals]=false", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { totalDocs?: number } | null) => {
        if (!cancelled) setCount(d?.totalDocs ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);
  return count;
};

/** Ссылки на кастомные страницы админки — в начале бокового меню. */
export const NavLinks = () => {
  const pathname = usePathname();
  const { user } = useAuth();
  const pending = usePendingResults(pathname);

  const links = [
    { href: "/admin/reception", label: "🛎️ Ресепшен" },
    ...(isAdminUser(user) ? [{ href: "/admin/bulk", label: "🗂️ Массовые действия" }] : []),
    { href: "/admin/stats", label: "📊 Статистика" },
    {
      href: PENDING_RESULTS_HREF,
      label: `✅ Проверка результатов${pending ? ` (${pending})` : ""}`,
    },
    { href: "/admin/globals/wa-points", label: "🧮 Калькулятор очков" },
  ];

  return (
    <NavGroup label="Работа">
      {links.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link key={href} className="nav__link" href={href} prefetch={false}>
            {active && <div className="nav__link-indicator" />}
            <span className="nav__link-label">{label}</span>
          </Link>
        );
      })}
    </NavGroup>
  );
};
