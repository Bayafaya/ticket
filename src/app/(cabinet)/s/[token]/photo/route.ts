import { readFile } from "fs/promises";
import path from "path";

import { MEDIA_DIR } from "@/modules/admin/collections/Media";
import { relId } from "@/modules/admin/lib/crm";
import { getStudentByToken } from "@/modules/cabinet/getCabinet";

export const dynamic = "force-dynamic";

/** Фото ученика для его кабинета. Сами файлы в /api/media закрыты для анонимов. */
export const GET = async (_req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const found = await getStudentByToken((await params).token);
  const photoId = found ? relId(found.student.photo) : null;
  if (!found || photoId === null) return new Response("Not found", { status: 404 });

  const media = await found.payload
    .findByID({ collection: "media", id: photoId, depth: 0 })
    .catch(() => null);
  const file = media?.sizes?.thumb?.filename ?? media?.filename;
  if (!media || !file) return new Response("Not found", { status: 404 });

  try {
    const body = await readFile(path.join(MEDIA_DIR, path.basename(file)));
    return new Response(body, {
      headers: {
        "Content-Type": media.sizes?.thumb?.mimeType ?? media.mimeType ?? "image/jpeg",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
};
