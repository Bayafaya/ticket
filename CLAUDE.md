# CLAUDE.md

Руководство для Claude Code и разработчиков по работе с этим репозиторием.
Бизнес-требования и правила предметной области — в [SPEC.md](SPEC.md).

## Что это

CRM для тренера по плаванию: ученики, группы, абонементы (N занятий за M дней, заморозки), отметка
посещений (тренером или на ресепшене с временем прихода) со списанием занятий с абонемента, результаты
по дисциплинам и их динамика, очки World Aquatics с калькулятором, **геймификация для детей**: рейтинги,
звания, награды.

Две части в одном Next.js-приложении:

- **Админка** (`/admin`) — Payload CMS, для тренера; плюс свои страницы `/admin/reception`,
  `/admin/bulk`, `/admin/stats` (меню «Работа»).
- **Кабинет ученика** (`/s/<token>`) — публичная страница по личной ссылке, **mobile-first**
  (ученики и родители открывают её с телефона; десктоп не приоритет). Чтение + ввод своих результатов
  (server actions, ждут проверки тренером).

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
yarn dev                         # http://localhost:3000 → редирект на /admin; кабинет: /s/<token>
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
  app/(cabinet)/              # кабинет ученика — отдельный root layout (свои <html>/<body>)
    layout.tsx, cabinet.css   # глобальные стили кабинета, классы с префиксом cab-
    s/[token]/page.tsx        # страница кабинета (?w=YYYY-MM-DD — неделя тренировок); not-found.tsx — «Ссылка не работает»
    s/[token]/day/[date]/     # план тренировки на день (date = YYYY-MM-DD)
    s/[token]/photo/route.ts  # фото ученика по токену (файлы media закрыты для анонимов)
  modules/cabinet/
    getCabinet.ts             # getStudentByToken + загрузка данных кабинета (server-only, Local API)
    getProfile.ts             # игровой профиль: звание, награды, рейтинги, задания, объявления, инфо
    getTrainings.ts           # неделя тренировок и план на день для групп ученика
    actions.ts                # server actions: ученик добавляет/удаляет свой непроверенный результат
    format.ts                 # склонения, короткие даты для телефона
    ui/ProfileHeader.tsx      # шапка-профиль: аватар, звание, плитки, шкала посещений, полоса наград
    ui/RatingSection.tsx      # КЛИЕНТСКИЙ компонент рейтинга (вкладки, разделы, Группа/Все)
    ui/ResultForm.tsx         # КЛИЕНТСКАЯ форма «Добавить свой результат» (useActionState)
    ui/*Section.tsx           # награды, задания/объявления, тренировки, результаты, абонемент, посещения, инфо
  modules/admin/
    payload.config.ts         # конфиг Payload (алиас @payload-config)
    payload-types.ts          # СГЕНЕРИРОВАННЫЕ типы — не редактировать, запускать yarn generate:types
    collections/
      Students.ts             # ученики (+ виртуальное поле «Текущий абонемент», каскадное удаление)
      Groups.ts               # группы и расписание (нельзя удалить группу с занятиями)
      SubscriptionPlans.ts    # шаблоны абонементов (кол-во занятий + срок в днях)
      Subscriptions.ts        # абонементы учеников (автозаполнение из шаблона, статус)
      Lessons.ts              # занятия: группа + дата, план тренировки (richText) + отмеченные ученики → посещения
      Attendances.ts          # журнал посещений (служебный, только чтение в UI), время прихода/опоздание
      Distances.ts            # «Дисциплины» (слаг остался distances): раздел, длина, название, что измеряем
      Results.ts              # результат ученика по дисциплине: valueText + value (+ виртуальное «К прошлому»)
      Announcements.ts        # объявления и задания в кабинет (всем / группам / ученикам)
      Media.ts                # фото учеников (upload в MEDIA_DIR, по умолчанию ./media)
      Users.ts                # тренеры/админы (auth-коллекция)
    globals/
      ClubInfo.ts             # «Информация для учеников»: правила, соревнования, календарный план, контакты
      ClubSettings.ts         # «Настройки секции»: порог опоздания, сколько минут «на тренировке»
      WaPoints.ts             # «Очки World Aquatics»: таблицы базовых времён (бассейн × пол × «действует с») + калькулятор
    endpoints.ts              # POST /api/reception/check-in|undo, /api/bulk/subscriptions (только для req.user)
    views/                    # свои страницы админки: AdminPage (обёртка DefaultTemplate), Reception*, Bulk*, StatsView
    components/
      StudentProgress.tsx     # серверный компонент «Динамика» на вкладке «Результаты» ученика
      StudentAccessLink.tsx   # клиентский компонент поля accessToken: копировать/перевыпустить ссылку
      NavLinks.tsx            # группа меню «Работа» (beforeNavLinks): Ресепшен, Массовые действия, Статистика,
                              #   Проверка результатов (N) — счётчик через REST /api/results/count, Калькулятор очков
      WaCalculator.tsx        # КЛИЕНТСКИЙ калькулятор очков WA — общий для админки (custom.scss) и кабинета (cabinet.css)
      WaCalculatorField.tsx   # ui-поле глобала wa-points: калькулятор по сохранённым таблицам
      WaTableRowLabel.tsx     # заголовок строки таблицы: «25 м · мужчины · с 01.09.2026»
    lib/crm.ts                # общая бизнес-логика: даты, статусы, подбор и пересчёт абонемента, заморозки, опоздание
    lib/access.ts             # роли пользователей (admin / staff), isAdminUser, adminOnlyField
    lib/swim.ts               # разделы, measure (время/раз/метры), парсинг/форматирование/сравнение результатов
    lib/waPoints.ts           # ЧИСТАЯ логика очков World Aquatics (и для браузера): формула, дистанции, встроенные таблицы
    lib/waPointsData.ts       # загрузка таблиц из глобала (loadWaTables) и пересчёт results.waPoints (recomputeWaPoints)
    lib/progress.tsx          # серии результатов (buildResultSeries) и Sparkline — общие для админки и кабинета
    lib/game.ts               # ЧИСТАЯ логика игры: звания, опыт, награды, рейтинги (buildGame)
    lib/gameData.ts           # загрузка данных всего клуба для buildGame (loadGame), настройки секции
    lib/reception.ts          # отметка на ресепшене, отмена, массовые изменения абонементов
    lib/accessToken.ts        # генерация/проверка токена личной ссылки (работает в Node и браузере)
    lib/richText.ts           # lexicalHasContent — пустой ли Lexical-документ
next.config.ts                # withPayload, редирект / → /admin
docker-compose.yml            # Postgres + MinIO (MinIO не используется — фото лежат на диске)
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
   абонемента всегда **пересчитывается заново** как количество посещений + `sessionsUsedBefore`,
   а не инкрементируется.

Источник истины для «использовано занятий» — журнал `attendances` + `sessionsUsedBefore`
(«Использовано раньше» — занятия, отхоженные до ввода абонемента в программу). Никогда не меняй
`sessionsUsed` напрямую, только через `recountSubscription` (и `Subscriptions.beforeChange`, который
пересчитывает его при создании и при изменении `sessionsUsedBefore`).

Заморозка после окончания (`graceDays`, по умолчанию `DEFAULT_GRACE_DAYS` = 10, копируется из типа
абонемента при создании; `null` у старых абонементов = по умолчанию):

- Статус `grace` («Заморозка»): срок вышел, занятия остались, сегодня ≤ `lastUsableDay(sub)`
  (= окончание + `graceDays`). С такого абонемента списываются занятия (`findAvailableSubscription`).
- «Можно ли списать/показать как действующий» — **только через `isUsableStatus(status)`**, не через
  `=== "active"`. Во все `select` по абонементам, где считается статус, добавляй `graceDays`.
- В игре покрытие абонемента — до `lastUsableDay`; у абонемента с `sessionsUsedBefore > 0` — с дня
  создания (`createdAt`), иначе ученик получит «пропуски» за дни до ввода в программу.

Результаты:

- Дисциплина (`distances`) задаёт `measure`: `time` (меньше — лучше), `time_more` (время, больше — лучше),
  `reps`, `meters` (больше — лучше). У плавательных стилей всегда `time`.
- Результат вводится строкой в `valueText` (`32.15`, `1:05.32`, `25`, `18.5`); `Results.beforeChange`
  разбирает его через `parseResultValue`, нормализует `valueText` и пишет число в `value`
  (мс для времени). **Сравнивать только через `compareValues(a, b, measure)`**, не через `<`.
- Результаты сравниваются только внутри серии «ученик + дисциплина + бассейн (25/50 м)»; у ОФП
  (`stroke: "dryland"`) `pool = null`.
- `StudentProgress` — серверный React-компонент (`type: "ui"` поле), получает `payload`, `id`, `req`
  из пропсов Payload. Путь компонента задаётся относительно `src/modules/admin`
  (`"/components/StudentProgress#StudentProgress"`); после добавления/переименования компонентов —
  `yarn generate:importmap`. Стили — inline с CSS-переменными темы Payload (`--theme-elevation-*`,
  `--theme-success-500`, `--theme-error-500`), чтобы работала тёмная тема.

Очки World Aquatics (SPEC 3.13):

- `P = ⌊1000 · (B/T)³⌋`, B и T в сотых; считается в BigInt (`waPoints`) — без ошибок плавающей точки.
  Сверено со всеми ячейками официальных PDF 2026: расходится только там, где T/B ровно 1.25 или 1.111…
  (таблицы сгенерированы во float и дают на 1 очко меньше) — это ожидаемо, не «чините».
- Очки только у плавательных стилей без `title`, с длиной из `WA_EVENTS` (100 к/п — только 25 м), при
  указанном `students.gender` и бассейне 25/50. Таблица — `pickWaTable`: последняя с `validFrom` ≤ дня
  результата, иначе самая ранняя.
- `results.waPoints` **хранится** (сортировка списка) и руками не меняется: считает `Results.beforeChange`;
  `recomputeWaPoints(req, { where })` пересчитывает при смене пола (`Students.afterChange`), стиля/длины/
  названия дисциплины (`Distances.afterChange`) и таблиц (`afterChange` глобала). Он обновляет через
  `context: { waPointsOnly: true }` — тогда `Results.beforeChange` больше ничего не трогает.
- Таблицы: глобал `wa-points`, массив `tables` (времена текстом). Пустой массив → `afterRead` подставляет
  `BUILTIN_WA_TABLES` (их же берёт `loadWaTables`), так что «из коробки» очки есть. Хуки глобала идут
  **до** проверки полей — неразобранное время не затирать, иначе тренер увидит не ту ошибку.
- Новые таблицы World Aquatics выходят раз в год (25 м — с 01.09, 50 м — с 01.01): тренер добавляет их сам
  в админке; при желании допишите их и в `BUILTIN_WA_TABLES`.

## Планы тренировок

- План живёт в **занятии** (`lessons.plan`, Lexical richText без upload/relationship/blocks) +
  `lessons.volume` (метры). Тренер может создать занятие заранее только с планом, а отметить
  пришедших позже в нём же.
- **Одно занятие на группу в день** — проверяется в `Lessons.beforeChange` (иначе план и отметки
  разъедутся по разным записям).
- `lessons.hasPlan` вычисляется в `beforeChange` через `lexicalHasContent` и хранится в БД — по нему
  фильтруются дни с планом в кабинете. Не выставляй его вручную.
- Запросы «по календарному дню» к БД: `date: dayKeyQueryRange(from, to)` (широкий диапазон) +
  дофильтровка `toDayKey(...)`. Ключи дней (`YYYY-MM-DD`) форматируй через `formatDayKey` из
  `modules/cabinet/format.ts` (UTC-полдень, без сдвига поясов), а не через `new Date(key)`.
- В кабинете план рендерится `RichText` из `@payloadcms/richtext-lexical/react` (серверно, без JS),
  стили — `.cab-plan` в `cabinet.css`. Ученик видит планы только своих групп.

## Ресепшен и посещаемость

- Отметка на ресепшене = `checkInStudent` (`lib/reception.ts`): находит/создаёт сегодняшнее занятие
  группы и добавляет ученика в `attendees` с `context: { arrivals: { [studentId]: ISO } }`.
  `Lessons.afterChange` пишет `arrivedAt` и `lateMinutes` (`lateMinutesFor` — к ближайшему занятию группы
  по расписанию в этот день недели). Весь поток списания (П1–П9) остаётся тем же.
- Порог опоздания и окно «сейчас на тренировке» — глобал `club-settings` (`loadClubSettings`).
- Заморозки/продления/бонусы — массив `subscriptions.adjustments`. В `endDate`/`sessionsTotal`
  хранится итог; `beforeChange` применяет **разницу** между старым и новым массивом, поэтому повторное
  сохранение формы ничего не сдвигает. Не меняй `endDate` «вручную» в коде при добавлении строки.

## Роли пользователей

- `users.role`: `admin` («Полный доступ», по умолчанию — у старых пользователей тоже) / `staff`
  («Сотрудник»). Пустая роль = admin (`isAdminUser`), чтобы никого не запереть.
- Только admin: `subscriptions.endDate/sessionsTotal/sessionsUsedBefore` (update), `graceDays` и
  `adjustments` (create + update), `users.role`, создание/удаление пользователей, `/admin/bulk` и
  `POST /api/bulk/subscriptions`, изменение глобала `wa-points` (таблицы очков). Сделано field-level `access` (`adminOnlyField`): Payload применяет его
  в `beforeValidate` полей **до** `beforeChange` коллекции и при отказе подставляет старое значение,
  поэтому хуки видят исходные данные. Local API (`overrideAccess: true`) права не проверяет —
  в эндпоинтах проверяй `isAdminUser(req.user)` сам.

## Геймификация

- Всё считается на лету в `buildGame` (`lib/game.ts`) из посещений, проведённых занятий (с ≥ 1 отмеченным),
  абонементов и результатов **всего клуба** (`loadGame`), ничего не хранится в БД. Правила — SPEC 4.5–4.7.
- `game.ts` не зависит от Payload — меняй пороги званий (`TITLES`), опыт (`XP`), награды (`AWARDS`) там же.
- **Непроверенные результаты** (`results.approved = false`, ввёл ученик) не участвуют в рейтинге, наградах,
  опыте, заданиях, динамике и «К прошлому»: при чтении результатов для этого всегда добавляй
  `approved: { not_equals: false }` (`not_equals` в Drizzle-адаптере включает NULL).
- Кабинет получает рейтинг одним объектом (`RatingData`) и переключает вкладки на клиенте. В нём только
  имена в рейтинге (`ratingDisplayName`), эмодзи/цвет звания и результаты — без телефонов и заметок.
- Свои admin-страницы: компонент в `admin.components.views` (путь от `src/modules/admin`), обёрнутый
  в `AdminPage` (проверка `req.user` + `DefaultTemplate`); после добавления — `yarn generate:importmap`.

## Кабинет ученика

- Доступ — по секретному токену в URL (`students.accessToken`, 32 символа base64url). Токен
  создаётся в `Students.beforeChange`, если его нет; тренер копирует или перевыпускает ссылку в
  сайдбаре карточки ученика (перевыпуск меняет значение в форме, ссылка начинает работать после «Сохранить»).
- Страница — серверный компонент, данные берутся через Local API (`overrideAccess` по умолчанию),
  REST/GraphQL API для анонимов закрыт (коллекции требуют авторизации). Поле `accessToken`
  дополнительно закрыто на чтение без `req.user`.
- Запись из кабинета — только через server actions в `modules/cabinet/actions.ts`: каждый action сам
  проверяет токен (`getStudentByToken`), валидирует ввод и пишет через Local API; сейчас это только
  результаты ученика (`source: "student"`, `approved` = настройка «сразу в рейтинг», по умолчанию false;
  лимиты на количество) и удаление своего непроверенного результата. После записи — `revalidatePath`.
- **В кабинет попадает только то, что явно выбрано в `getCabinet`/`getProfile`.** Не передавай в UI целые
  документы: заметки тренера (`notes`) и служебные поля ученику не показываются. Других учеников ученик
  видит только в рейтинге (имя, звание, результаты, %).
- Фото: коллекция `media` закрыта для анонимов; кабинет берёт файл через `/s/<token>/photo`.
- При `find` с `depth: 1` по результатам/посещениям задавай `select`, иначе подтянется `student`
  и на каждую строку посчитается «Текущий абонемент» (N+1).
- Для `/s/*` в `next.config.ts` заданы `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`,
  `Cache-Control: private, no-store`.
- Вёрстка mobile-first: одна колонка `max-width: 480px`, крупные цифры, липкая навигация по
  разделам, `env(safe-area-inset-*)`, светлая/тёмная тема через `prefers-color-scheme`.
  Обычный CSS (`cabinet.css`), без UI-библиотек. Новые стили — через CSS-переменные из `:root`.
- `accessToken` намеренно **не** `unique` (только `index`): добавление unique-ограничения на таблицу
  с данными заставляет Drizzle push предлагать TRUNCATE таблицы.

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
- Вкладки (`type: "tabs"`) без `name` — чисто визуальные, на схему БД не влияют.
- Виртуальные поля (`virtual: true`: `status`, `sessionsLeft`, `currentSubscription`, `results.change`)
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

## Деплой

- Один EC2-сервер, `docker-compose.prod.yml`: `db` (Postgres 16, volume `db-data`), `app`
  (`docker/prod/Dockerfile`, Next standalone, фото в volume `media-data` → `/app/media`),
  `caddy` (HTTPS, `docker/prod/Caddyfile`).
  Настройки — `.env.production` на сервере (шаблон `.env.production.sample`), репозиторий — `~/crm`.
- CI (`delivery.yml`): lint + `lint:type`; на push в `main` — SSH на сервер, `git reset --hard
  origin/main` и `docker compose ... up -d --build`. Включается переменной `DEPLOY_ENABLED=true`,
  секреты `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`.
- **Никогда не делай на сервере `docker system prune --volumes` / `docker compose down -v`** — в volume база и фото.

## База данных и миграции

- В dev Payload синхронизирует схему автоматически (Drizzle push). Если удаляется или
  переименовывается таблица/колонка с данными, `yarn dev` **зависает на интерактивном
  вопросе в терминале** («create table / rename table», «accept data loss?»). Запускай dev
  в интерактивном терминале или подготовь БД заранее.
- Миграции — в `src/migrations`, подключены через `prodMigrations` в `payload.config.ts`: в production
  push не работает, и Payload сам применяет новые миграции при старте. **После любого изменения
  полей коллекций, перед деплоем** создай миграцию:
  `NODE_OPTIONS=--no-deprecation npx -y -p node@22 node node_modules/payload/bin.js migrate:create <name>`
  (через `yarn payload` на Windows + Node 24 падает). Локально dev продолжает работать через push.
- Переименование колонки с данными `migrate:create` (как и push) спрашивает интерактивно. Делай так:
  ручная миграция с `ALTER TABLE … RENAME` + копия последнего `.json`-снапшота с переименованными
  колонками (см. `20261209_120000_results_value`), тот же `RENAME` руками в dev-БД, и только потом
  `migrate:create` для остального. Проверка, что снапшот совпадает со схемой:
  `migrate:create check --skip-empty` не должен создать файл.
- Перед деструктивными операциями с БД делай бэкап: `docker exec ticket-main-db-1 pg_dump -U postgres postgres > backup.sql`.
- Сброс пароля пользователя админки: пароль хранится как PBKDF2 (sha256, 25000 итераций,
  keylen 512, hex-соль 32 байта) в `users.hash`/`users.salt`; проще всего — через «Забыли пароль»
  или Local API `payload.update({ collection: 'users', id, data: { password } })`.

## Известные проблемы / техдолг

- В `package.json` остались неиспользуемые зависимости старого клиента (antd, antd-mobile,
  next-intl, react-query, zustand, axios, lodash, dayjs, eslint-plugin-i18next, …) — можно удалить.
- ESLint: `max-lines` (200) — только предупреждение. `jsdoc/require-param` и `require-returns`
  выключены: их автофикс вставлял пустые `@param root0` в код.
- `jest.config.ts` настроен под jsdom/next-intl; тестов сейчас нет.
- `.env` (dev) исторически закоммичен в git — в продакшене используй новые секреты.
- MinIO в `docker-compose.yml` не используется (фото лежат в `./media`, в git не попадают).
- Рейтинг и награды пересчитываются на каждый запрос кабинета по данным всего клуба — для одной секции
  это быстро; при сотнях учеников можно добавить кеш (`unstable_cache` на `loadGameInput`).
- `yarn payload run <script.ts>` на Windows + Node 24 падает (tsx не грузит `node:crypto`). Для
  разовых скриптов с Local API используй временный dev-only route handler и удаляй его после.
- `.next/types` может содержать устаревшие типы удалённых страниц — при ошибках `tsc` из `.next/`
  удали папку `.next` при остановленном dev-сервере.

## Соглашения

- Код и идентификаторы — на английском, тексты интерфейса и сообщения ошибок — на русском.
- Форматирование: 2 пробела, двойные кавычки, `import/order` с алфавитной сортировкой.
- Общую логику, используемую несколькими коллекциями, выноси в `src/modules/admin/lib/`.
- Не редактируй сгенерированные файлы: `payload-types.ts`, `src/app/(payload)/**` (кроме `custom.scss`).
- Коммиты — короткие, по делу; не коммить `.env`.
