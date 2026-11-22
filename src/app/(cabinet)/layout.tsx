import type { Metadata, Viewport } from "next";
import React from "react";

import "./cabinet.css";

export const metadata: Metadata = {
  title: "Личный кабинет",
  // Личные ссылки не должны попадать в поисковики
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5f9" },
    { media: "(prefers-color-scheme: dark)", color: "#0e141b" },
  ],
};

const CabinetLayout = ({ children }: { children: React.ReactNode }) => (
  <html lang="ru">
    <body>{children}</body>
  </html>
);

export default CabinetLayout;
