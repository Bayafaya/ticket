import path from "path";
import { fileURLToPath } from "url";

import { postgresAdapter } from "@payloadcms/db-postgres";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { ru } from "@payloadcms/translations/languages/ru";
import { buildConfig } from "payload";
import sharp from "sharp";

import { migrations } from "../../migrations";
import { AnnouncementsCollection } from "./collections/Announcements";
import { AttendancesCollection } from "./collections/Attendances";
import { DistancesCollection } from "./collections/Distances";
import { GroupsCollection } from "./collections/Groups";
import { LessonsCollection } from "./collections/Lessons";
import { MediaCollection } from "./collections/Media";
import { ResultsCollection } from "./collections/Results";
import { StudentsCollection } from "./collections/Students";
import { SubscriptionPlansCollection } from "./collections/SubscriptionPlans";
import { SubscriptionsCollection } from "./collections/Subscriptions";
import { UsersCollection } from "./collections/Users";
import { crmEndpoints } from "./endpoints";
import { ClubInfoGlobal } from "./globals/ClubInfo";
import { ClubSettingsGlobal } from "./globals/ClubSettings";
import { WaPointsGlobal } from "./globals/WaPoints";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

export default buildConfig({
  admin: {
    user: UsersCollection.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: " — CRM тренера",
    },
    dateFormat: "dd.MM.yyyy",
    components: {
      beforeNavLinks: ["/components/NavLinks#NavLinks"],
      views: {
        reception: { Component: "/views/ReceptionView#ReceptionView", path: "/reception" },
        bulk: { Component: "/views/BulkView#BulkView", path: "/bulk" },
        stats: { Component: "/views/StatsView#StatsView", path: "/stats" },
      },
    },
  },
  i18n: {
    supportedLanguages: { ru },
    fallbackLanguage: "ru",
  },
  collections: [
    StudentsCollection,
    GroupsCollection,
    SubscriptionsCollection,
    LessonsCollection,
    AttendancesCollection,
    ResultsCollection,
    AnnouncementsCollection,
    DistancesCollection,
    SubscriptionPlansCollection,
    MediaCollection,
    UsersCollection,
  ],
  globals: [ClubInfoGlobal, ClubSettingsGlobal, WaPointsGlobal],
  endpoints: crmEndpoints,
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || "",
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: postgresAdapter({
    // В production push схемы выключен: миграции из src/migrations применяются при старте
    prodMigrations: migrations,
    pool: {
      connectionString: process.env.DATABASE_URI || "",
    },
  }),
  sharp,
  plugins: [],
});
