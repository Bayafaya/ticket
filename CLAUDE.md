# CLAUDE.md

Руководство для Claude Code и разработчиков по работе с этим репозиторием.
Бизнес-требования и правила предметной области — в [SPEC.md](SPEC.md).

## Что это

CRM для тренера: ученики, группы, абонементы (N занятий за M дней), отметка посещений
со списанием занятий с абонемента. Сейчас проект — **только админка Payload CMS**;
клиентская часть удалена и будет делаться позже отдельно.

Исторически репозиторий был сервисом продажи билетов в кино (`new-levante-yandex`,
коллекции `movies`/`orders`) — эта логика полностью удалена, не возвращай её.

## Стек

- **Next.js 15** (App Router) + **Payload CMS 3.85** (админка и REST/GraphQL API в одном приложении)
- **PostgreSQL 16** через `@payloadcms/db-postgres` (Drizzle)
- TypeScript (strict), yarn 1, Node 18+ (локально используется Node 24)
- Интерфейс админки на русском (`@payloadcms/translations/languages/ru`)

## Команды

```bash
docker compose up -d main-db     # Postgres на localhost:5432 (postgres/postgres)
yarn dev                         # http://localhost:3000 → редирект на /admin
yarn generate:types              # перегенерировать src/modules/admin/payload-types.ts
yarn generate:importmap          # после добавления кастомных React-компонентов в админку
yarn build                       # production-сборка (output: standalone)
yarn lint / yarn lint:fix
npx tsc --noEmit                 # проверка типов (см. «Известные проблемы» про lint:type)
```

Переменные окружения — в `.env` (не коммитится): `DATABASE_URI`, `PAYLOAD_SECRET`,
опционально `APP_TIMEZONE` (по умолчанию `Asia/Bishkek`).

## Структура

```
src/
  app/(payload)/              # сгенерировано Payload — не редактировать руками (кроме custom.scss)
  modules/admin/
    payload.config.ts         # конфиг Payload (алиас @payload-config)
    payload-types.ts          # СГЕНЕРИРОВАННЫЕ типы — не редактировать, запускать yarn generate:types
    collections/
      Students.ts             # ученики (+ виртуальное поле «Текущий абонемент», каскадное удаление)
      Groups.ts               # группы и расписание (нельзя удалить группу с занятиями)
      SubscriptionPlans.ts    # шаблоны абонементов (кол-во занятий + срок в днях)
      Subscriptions.ts        # абонементы учеников (автозаполнение из шаблона, статус)
      Lessons.ts              # занятия: группа + дата + отмеченные ученики → посещения
      Attendances.ts          # журнал посещений (служебный, только чтение в UI)
      Users.ts                # тренеры/админы (auth-коллекция)
    lib/crm.ts                # общая бизнес-логика: даты, статусы, подбор и пересчёт абонемента
next.config.ts                # withPayload, редирект / → /admin
docker-compose.yml            # Postgres + MinIO (MinIO сейчас не используется)
docker/{dev,prod}/Dockerfile  # образы для деплоя
.github/workflows/delivery.yml
```

Путь-алиасы: `@/*` → `src/*`, `@payload-config` → `src/modules/admin/payload.config.ts`.

## Как устроена бизнес-логика

Вся логика — в хуках коллекций Payload, отдельного бэкенда нет.

Поток отметки посещения:

1. Тренер сохраняет **Занятие** (`lessons`) с отмеченными учениками (`attendees`).
2. `Lessons.beforeChange` проверяет, что у каждого *нового* отмеченного есть действующий
   абонемент на дату занятия; иначе — `APIError` со списком имён, сохранение отменяется.
3. `Lessons.afterChange` синхронизирует **Посещения** (`attendances`): создаёт новые,
   удаляет снятых, обновляет дату/группу у существующих.
4. `Attendances.beforeChange` (create) выбирает абонемент через `findAvailableSubscription`.
5. `Attendances.afterChange/afterDelete` вызывают `recountSubscription` — `sessionsUsed`
   абонемента всегда **пересчитывается заново** как количество посещений, а не инкрементируется.

Источник истины для «использовано занятий» — журнал `attendances`. Никогда не меняй
`sessionsUsed` напрямую, только через `recountSubscription`.

## Правила и подводные камни Payload

- **В `beforeChange` при update приходят только изменённые поля.** Для вычислений
  собирай полную версию: `const data = { ...(originalDoc ?? {}), ...incoming }`, а
  возвращай `{ ...incoming, ...вычисленныеПоля }` — не возвращай весь `originalDoc`
  (в нём виртуальные и join-поля).
- **Всегда передавай `req`** во вложенные вызовы Local API (`req.payload.find/update/create/delete`)
  внутри хуков — так они идут в одной транзакции, и ошибка откатывает всё.
- Local API по умолчанию `overrideAccess: true`, поэтому хуки могут писать в `attendances`,
  хотя в UI у неё `create/update/delete: () => false`.
- Ошибки, которые должен увидеть тренер: `throw new APIError(message, 400, null, true)`
  (последний аргумент `isPublic`), текст — на русском.
- Поля-связи могут прийти как id или как объект — используй `relId()` из `lib/crm.ts`.
- `payload.delete({ where })` не бросает исключение при частичных ошибках — проверяй `errors`,
  если это важно.
- При удалении документа Postgres-FK ставит `NULL` в ссылающихся строках, поэтому чистку
  связанных записей делай в `beforeDelete`, а не в `afterDelete`.
- У relationship с `filterOptions` Payload валидирует значение на сервере; для `lessons.attendees`
  валидация намеренно отключена (`validate: () => true`), чтобы старые занятия сохранялись,
  даже если ученик ушёл из группы.
- Виртуальные поля (`virtual: true`: `status`, `sessionsLeft`, `currentSubscription`)
  не хранятся в БД — по ним **нельзя фильтровать и сортировать**.
- `Students.currentSubscription` делает запрос на каждого ученика (N+1). Чтобы не тянуть
  его при служебном чтении ученика из хуков, передавай `context: { skipSubscriptionInfo: true }`.
- После любого изменения полей коллекций: `yarn generate:types`, затем `npx tsc --noEmit`.
- Подписи полей, коллекций и групп меню — на русском; группы меню: `CRM` и `Настройки`.

## Даты

Даты хранятся как `timestamptz`. Календарный день считается в часовом поясе `APP_TIMEZONE`
через `toDayKey()` (`YYYY-MM-DD`), сравнение «попадает ли дата в срок абонемента» — по этим
строкам. Не сравнивай даты через `getTime()`/`<` напрямую — при date-only пикере время
в БД может быть полднем или полуночью в разных поясах. Дата окончания абонемента включительная.

## База данных и миграции

- В dev Payload синхронизирует схему автоматически (Drizzle push). Если удаляется или
  переименовывается таблица/колонка с данными, `yarn dev` **зависает на интерактивном
  вопросе в терминале** («create table / rename table», «accept data loss?»). Запускай dev
  в интерактивном терминале или подготовь БД заранее.
- Миграций (`src/migrations`) пока нет. Перед первым продакшен-деплоем нужно:
  `yarn payload migrate:create` и выполнять `yarn payload migrate` при старте — в production
  push не работает.
- Перед деструктивными операциями с БД делай бэкап: `docker exec ticket-main-db-1 pg_dump -U postgres postgres > backup.sql`.
- Сброс пароля пользователя админки: пароль хранится как PBKDF2 (sha256, 25000 итераций,
  keylen 512, hex-соль 32 байта) в `users.hash`/`users.salt`; проще всего — через «Забыли пароль»
  или Local API `payload.update({ collection: 'users', id, data: { password } })`.

## Известные проблемы / техдолг

- `yarn lint:type` используется в CI (`delivery.yml`) и в `.husky/pre-commit`, но **скрипта нет**
  в `package.json` — CI и pre-commit падают. Нужно добавить `"lint:type": "tsc --noEmit"`.
- В `package.json` остались зависимости удалённой клиентской части (antd, antd-mobile,
  next-intl, react-query, zustand, axios, lodash, dayjs, …) и в ESLint — правила под next-intl
  (`no-restricted-imports` на `@/i18n/navigation`, `eslint-plugin-i18next`). Чистить вместе
  с началом новой клиентской части.
- `jest.config.ts` настроен под jsdom/next-intl; тестов сейчас нет.
- Деплой (`delivery.yml`): prod-образ собирается с `.env.production.sample`, где нет
  `DATABASE_URI`/`PAYLOAD_SECRET`, а `docker run` их не передаёт. Скрипт деплоя делает
  `docker system prune -af --volumes` на сервере — **не размещай Postgres в docker volume на
  этом же хосте**, данные будут удалены.
- MinIO в `docker-compose.yml` не используется (загрузки файлов сейчас нет).
- `.next/types` может содержать устаревшие типы удалённых страниц — при ошибках `tsc` из `.next/`
  удали папку `.next` при остановленном dev-сервере.

## Соглашения

- Код и идентификаторы — на английском, тексты интерфейса и сообщения ошибок — на русском.
- Форматирование: 2 пробела, двойные кавычки, `import/order` с алфавитной сортировкой.
- Общую логику, используемую несколькими коллекциями, выноси в `src/modules/admin/lib/`.
- Не редактируй сгенерированные файлы: `payload-types.ts`, `src/app/(payload)/**` (кроме `custom.scss`).
- Коммиты — короткие, по делу; не коммить `.env`.
