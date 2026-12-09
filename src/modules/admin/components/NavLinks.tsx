"use client";

import { Link, NavGroup } from "@payloadcms/ui";
import { usePathname } from "next/navigation";
import React from "react";

const LINKS = [
  { href: "/admin/reception", label: "🛎️ Ресепшен" },
  { href: "/admin/bulk", label: "🗂️ Массовые действия" },
  { href: "/admin/stats", label: "📊 Статистика" },
];

/** Ссылки на кастомные страницы админки — в начале бокового меню. */
export const NavLinks = () => {
  const pathname = usePathname();
  return (
    <NavGroup label="Работа">
      {LINKS.map(({ href, label }) => {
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
