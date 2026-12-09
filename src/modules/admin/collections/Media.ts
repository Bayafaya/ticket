import path from "path";

import type { CollectionConfig } from "payload";

/** Папка с загруженными файлами. В Docker — volume (см. docker-compose.prod.yml). */
export const MEDIA_DIR = process.env.MEDIA_DIR || path.resolve(process.cwd(), "media");

/**
 * Фото учеников. Читать может только авторизованный пользователь админки;
 * ученик видит своё фото через /s/<token>/photo (проверка токена).
 */
export const MediaCollection: CollectionConfig = {
  slug: "media",
  labels: { singular: "Фото", plural: "Фото" },
  admin: {
    group: "Настройки",
    defaultColumns: ["filename", "updatedAt"],
  },
  upload: {
    staticDir: MEDIA_DIR,
    mimeTypes: ["image/*"],
    adminThumbnail: "thumb",
    imageSizes: [{ name: "thumb", width: 320, height: 320, position: "centre" }],
  },
  fields: [],
};
