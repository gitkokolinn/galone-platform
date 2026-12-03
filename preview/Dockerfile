# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY . .
RUN npm --prefix user ci && \
    VITE_PUBLIC_PREVIEW=true npm --prefix user run build && \
    npm --prefix admin ci && VITE_PUBLIC_PREVIEW=true npm --prefix admin run build && npm --prefix admin run build:live-staff && VITE_FINANCE_SHARED_TEST=true npm --prefix admin run build:finance-staff && npm --prefix admin run build:support-staff && \
    node scripts/precompress.mjs && npm --prefix api ci --omit=dev && \
    node -e "require('node:child_process').execFileSync(require('./api/node_modules/ffmpeg-static'),['-version'])" && \
    mkdir -p /runtime/usr/local/bin /runtime/app/user && \
    cp /usr/local/bin/node /runtime/usr/local/bin/node && \
    mv user/dist /runtime/app/user/dist-preview && \
    mkdir -p /runtime/app/admin && mv admin/dist /runtime/app/admin/dist-preview && mv admin/dist-live-staff /runtime/app/admin/dist-live-staff && mv admin/dist-finance-staff /runtime/app/admin/dist-finance-staff && mv admin/dist-support-staff /runtime/app/admin/dist-support-staff && \
    mv api preview staff-bot shared /runtime/app/ && \
    mkdir -p /runtime/app/docs && cp -R docs/knowledge-base /runtime/app/docs/ && \
    node --input-type=module -e "await import('/runtime/app/api/src/services/financeData.js')" && \
    rm -rf user/node_modules /root/.npm

FROM mysql:8.4
COPY --from=build /runtime /
WORKDIR /app
ENV PREVIEW_TRUST_PROXY=private SEED_DEMO_DATA=false GALONE_TESTING=true DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=galone_test DB_NAME=galone_test MYSQL_DATABASE=galone_test MYSQL_USER=galone_test MYSQL_INITDB_SKIP_TZINFO=1 YT_AUTOSTART=off CASHBACK_SCHEDULER=off DRAW_TIMEOUT_POLICY=not_started MIN_DEPOSIT_FOR_WITHDRAW=5000
EXPOSE 8080
ENTRYPOINT ["bash", "/app/preview/start.sh"]
