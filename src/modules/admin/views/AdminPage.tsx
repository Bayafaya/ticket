import { DefaultTemplate } from "@payloadcms/next/templates";
import { Gutter } from "@payloadcms/ui";
import { redirect } from "next/navigation";
import type { AdminViewServerProps, PayloadRequest } from "payload";
import React from "react";

type Props = AdminViewServerProps & {
  title: string;
  description?: string;
  path: string;
  children: (req: PayloadRequest) => Promise<React.ReactNode>;
};

/** Обёртка кастомной страницы админки: проверка входа + стандартный шаблон с меню. */
export const AdminPage = async ({
  initPageResult,
  params,
  searchParams,
  title,
  description,
  path,
  children,
}: Props) => {
  const { req, permissions, visibleEntities, locale } = initPageResult;
  if (!req.user) redirect(`/admin/login?redirect=${encodeURIComponent(path)}`);

  return (
    <DefaultTemplate
      i18n={req.i18n}
      locale={locale}
      params={params}
      payload={req.payload}
      permissions={permissions}
      searchParams={searchParams}
      user={req.user ?? undefined}
      visibleEntities={visibleEntities}
    >
      <Gutter>
        <h1 style={{ margin: "24px 0 4px" }}>{title}</h1>
        {description && (
          <p style={{ margin: "0 0 20px", color: "var(--theme-elevation-500)" }}>{description}</p>
        )}
        {await children(req)}
      </Gutter>
    </DefaultTemplate>
  );
};
