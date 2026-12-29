# Two images from one build (docs/DEPLOYMENT.md): `app` runs the shop and the cron container,
# `tools` migrates and seeds the database and carries the files of the server. Nothing in them
# belongs to one environment, so staging and production run the same images.

# Debian, because the native modules (argon2, sharp) come with glibc builds. Dependabot updates it.
FROM node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS with-openssl
# Prisma picks its migration engine by the OpenSSL it finds, during `npm ci` and again at run time.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

FROM with-openssl AS deps
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma/schema.prisma prisma/
# postinstall generates the Prisma client; the address is a placeholder nobody connects to.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm ci --no-fund --no-audit

FROM deps AS build
COPY . .
# No NEXT_PUBLIC_ variable here: Next.js would write its value into the code, and one image serves
# staging and production (src/lib/seo/site.ts).
RUN BUILD_STANDALONE=1 DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build
# A page prerendered without the address of the shop would show the default one to customers and
# to Google.
RUN if grep -rlE 'localhost:3000' .next/standalone/.next/server --include='*.html' --include='*.rsc' --include='*.body' --include='*.meta'; then \
      echo 'A prerendered file has the default address: make the page dynamic'; exit 1; \
    fi

FROM deps AS tools-deps
# Half of the size, and nothing the migrations or the seed load. deploy/smoke-test.sh runs both.
RUN cd node_modules && rm -rf next @next @rolldown lucide-react @img @tailwindcss lightningcss-* \
    playwright playwright-core typescript

FROM with-openssl AS tools
ENV NODE_ENV=production
COPY --from=tools-deps /app/node_modules ./node_modules
COPY package.json tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY src ./src
COPY --from=deps /app/src/generated ./src/generated
# Copied to the server by deploy/deploy.sh, so its files always match the version of the app.
COPY docker-compose.prod.yml ./stack/
COPY deploy ./stack/deploy
USER node
CMD ["sh", "stack/deploy/migrate.sh"]

FROM base AS app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
# Owned by root: the running app cannot change its own code.
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY public ./public
COPY scripts/cron-scheduler.mts ./scripts/
# Except for these folders, which docker-compose.prod.yml puts on volumes and in memory.
RUN mkdir -p .next/cache/images .next/cache/fetch-cache .next/server/route-cache /data/uploads && \
    chown node:node .next/cache/images .next/cache/fetch-cache .next/server/route-cache /data/uploads
USER node
EXPOSE 3000
CMD ["node", "server.js"]
