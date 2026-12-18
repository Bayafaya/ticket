import type { Access, FieldAccess } from "payload";

/**
 * Права пользователей админки.
 * admin — всё, включая сроки абонементов, заморозки, продления и бонусы;
 * staff — ресепшен/тренер: ученики, новые абонементы, отметки, результаты, но не сроки.
 */
export const USER_ROLE_OPTIONS = [
  { label: "Полный доступ", value: "admin" },
  { label: "Сотрудник (без продлений, заморозок и бонусов)", value: "staff" },
];

type UserLike = { role?: string | null } | null | undefined;

/** Пустая роль (старые пользователи) — полный доступ, чтобы никого не запереть. */
export const isAdminUser = (user: unknown): boolean =>
  Boolean(user) && (user as UserLike)?.role !== "staff";

export const adminOnly: Access = ({ req }) => isAdminUser(req.user);

export const adminOnlyField: FieldAccess = ({ req }) => isAdminUser(req.user);

/** Администратор — любого пользователя, сотрудник — только себя. */
export const adminOrSelf: Access = ({ req }) =>
  isAdminUser(req.user) || (req.user ? { id: { equals: req.user.id } } : false);

export const NO_RIGHTS_MESSAGE =
  "Сроки абонементов, заморозки, продления и бонусы меняет только администратор";
