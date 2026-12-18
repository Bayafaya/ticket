import { APIError, type Endpoint, type PayloadRequest } from "payload";

import { isAdminUser, NO_RIGHTS_MESSAGE } from "./lib/access";
import { bulkAdjustSubscriptions, cancelCheckIn, checkInStudent } from "./lib/reception";

/** Обёртка: только для вошедших в админку, ошибки — JSON { error } на русском. */
const handler =
  (
    fn: (req: PayloadRequest, body: Record<string, unknown>) => Promise<unknown>,
    { adminOnly = false } = {},
  ): Endpoint["handler"] =>
    async (req) => {
      if (!req.user) return Response.json({ error: "Войдите в админку" }, { status: 401 });
      if (adminOnly && !isAdminUser(req.user)) {
        return Response.json({ error: NO_RIGHTS_MESSAGE }, { status: 403 });
      }
      try {
        const body = ((await req.json?.()) ?? {}) as Record<string, unknown>;
        return Response.json(await fn(req, body));
      } catch (e) {
        const message =
          e instanceof APIError || (e instanceof Error && e.name === "ValidationError")
            ? e.message
            : "Не удалось сохранить. Обновите страницу и попробуйте ещё раз.";
        if (!(e instanceof APIError)) req.payload.logger.error(e);
        return Response.json({ error: message }, { status: 400 });
      }
    };

export const crmEndpoints: Endpoint[] = [
  {
    path: "/reception/check-in",
    method: "post",
    handler: handler((req, body) =>
      checkInStudent(req, Number(body.studentId), body.groupId ? Number(body.groupId) : null),
    ),
  },
  {
    path: "/reception/undo",
    method: "post",
    handler: handler(async (req, body) => {
      await cancelCheckIn(req, Number(body.attendanceId));
      return { ok: true };
    }),
  },
  {
    path: "/bulk/subscriptions",
    method: "post",
    handler: handler(
      (req, body) =>
        bulkAdjustSubscriptions(req, body as unknown as Parameters<typeof bulkAdjustSubscriptions>[1]),
      { adminOnly: true },
    ),
  },
];
