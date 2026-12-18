FROM node:22-alpine AS base
# sharp и некоторые нативные модули на Alpine (musl)
RUN apk add --no-cache libc6-compat
ENV NEXT_TELEMETRY_DISABLED=1

# 1–2. Зависимости и сборка в одном этапе: node_modules не копируются между этапами
# (лишняя копия ~1 ГБ на маленьком диске сервера давала «no space left on device»),
# кеш yarn удаляется сразу. Слой с yarn install по-прежнему кешируется, пока не менялся yarn.lock.
# Секреты (DATABASE_URI, PAYLOAD_SECRET) на этапе сборки не нужны — они передаются
# контейнеру при запуске через env_file.
FROM base AS builder
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 600000 && yarn cache clean
COPY . .
RUN yarn build

# 3. Рантайм: только standalone-сборка Next.js
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Папка для загруженных фото (в docker-compose.prod.yml сюда монтируется volume media-data)
RUN mkdir -p /app/media && chown nextjs:nodejs /app/media

USER nextjs
EXPOSE 3000

# Миграции из src/migrations применяются автоматически при старте (prodMigrations)
CMD ["node", "server.js"]
