# Owner testing preview

This is an isolated testing deployment using dummy funds.

- `VITE_PUBLIC_PREVIEW=true` builds the player against same-origin `/api` and `/ws`.
- `server.mjs` serves only the built player files and proxies player requests to the loopback API.
  Admin, testing, internal, bot, push and Telegram endpoints are blocked at the gateway.
  The gateway checks browser origins, limits API request sizes/rates and sends a CSP.
- `Dockerfile` packages the player, API and a loopback-only MySQL 8.4 test database in one container.
  Test guards remain enabled. External integration credentials remain unset.
- `start.sh` generates private random secrets at startup, initializes only `galone_test` and starts
  MySQL, the test API and gateway. No database port is published.
- The owner approved one reset on 14 November 2026. MySQL data and private DB/JWT runtime
  secrets now use the mounted `/data` volume. Use no personal data and no real funds.
- The separate admin interface is not deployed.

## Local gateway verification

Build with `VITE_PUBLIC_PREVIEW=true npm --prefix user run build -- --outDir dist-preview`.
Start the existing local API, then `node preview/server.mjs` (port 4173).
Run `node testing/public-preview.cjs`; set `PREVIEW_URL` to verify the eventual HTTPS URL.

Verified locally: frontend build, protected route rejection (including encoded path), health,
mobile login, WebSocket frames, wallet/profile layouts, language switching and same-origin browser
requests. Full local Docker image verification was blocked by the managed daemon's disk limit;
its failed build cache was cleaned without deleting the running database or its volumes.

## Hosting status: 2026-11-13

Deployed successfully in the user-selected Dwiha Railway account:
https://player-preview-testing.up.railway.app

Project: `2338a0a3-b34c-41b7-8541-34e58ca9129d` (`galone-owner-testing`)
Environment: `7e2ea3e1-2938-41a4-9141-5a6a930bc9a3` (`testing`)
Service: `28855e3f-ebec-4d36-9f9c-84f32eda780f` (`player-preview`)
Verified successful deployment: `75d63cc8-b333-4024-a813-77af464f5951`.

The service explicitly sets `RAILWAY_DOCKERFILE_PATH=preview/Dockerfile` and `PORT=8080`.
Railway's Docker parser does not support the managed development proxy's secret mount, so the shipped
Dockerfile uses normal TLS verification and contains no session-specific CA or private credentials.
The container stores generated secrets privately for restarts of the same instance.

Strict-TLS HTTPS health, player HTML and dummy-account login returned HTTP 200. Browser verification
of the deployed frontend/backend passed for protected routes, mobile login, live WebSocket frames,
wallet/profile pages, language switching and same-origin browser connections. The managed headless
browser did not trust its outbound proxy CA directly; the browser test therefore used a local HTTP
bridge to the deployed site with a TLS-verifying HTTPS client. TLS verification was not disabled.

The previous rejected account was not used for any project or deployment. No billing plan upgrade,
Git commit, or Git push was performed. Account credentials remain outside this project and source
uploads exclude local environment files. Dummy player login: `testuser` / `TestUser#2026`.

Owner color revision: original black/gold palette and purple curtains restored. The jade overrides
were removed while language and responsive improvements remain. Deployment SUCCESS and browser
checks passed, including computed original palette values on the deployed page.

The owner subsequently requested the entire original design. Original component classes/layouts were
restored from frontend commit `c4036fc932440a2f39393a0fd6faa082b270bf4c`. Custom design CSS and
new animal cards/labels were removed; the six-animal row, header, tabs and original forms returned.
Only the testing notice frame, translations and functional fixes remain. Player build and deployed
browser smoke checks passed after this restoration. Historical redesign-specific UX fixtures are
available under `test:ux:previous`; current `test:ux` runs the preview smoke test.

## Owner portal and persistence configuration

- The new image includes the admin UI at `/owner-testing/`, built with its own
  Vite base path and same-origin API/WebSocket URLs.
- Gateway access to admin/testing endpoints is enabled only when
  `ENABLE_TEST_ADMIN=true` AND `TEST_OWNER_PASSWORD` has at least 16 characters.
  Backend admin JWT and super-admin role checks still apply. Login is rate limited.
  Keep the owner password in hosting secrets. The owner email is `owner@example.test`.
- Settings accepts trusted HTTPS YouTube links, converts watch/live/share URLs to
  an embed URL, and broadcasts stream/pause/resume updates. Only YouTube frame
  origins are added to CSP. The live announcement placeholder is removed when
  an owner explicitly resumes the player. Paused-by-timeout games must first restart.
- The supplied owner video is `https://www.youtube.com/live/Hz1cNNgtLtM`.
  `TEST_YOUTUBE_URL` can seed it on a fresh testing database. Browser embedding is
  verified with remote media requests blocked; playback availability is unverified
  because this execution environment's outbound proxy rejects YouTube requests.
- For durable testing data, attach a persistent volume at `/data` and set
  `TEST_DATA_ROOT=/data`. MySQL uses `/data/mysql`; random DB and JWT secrets are
  kept separately at `/data/.preview-runtime.env`, outside the served files.
- Owner approval was received for a one-time testing reset. Two 500 MB volumes
  are now attached: `player-preview-volume` for database/secrets and
  `telegram-test-bot-volume` for durable bot offsets and workflow state.
  Public admin access stays disabled because the owner chose Telegram controls.

Checks: `testing/bonus-betting.cjs` reproduces register -> claim 2000 -> bet 1000
and verifies a 1000 balance. `testing/owner-ready.cjs` verifies admin login,
YouTube settings/iframe/CSP, and close -> draw -> result UI. Both passed locally.
`api/testing/youtube.test.js` verifies accepted links and rejects untrusted frames.

## Live Staff portal (2026-11-15)

A separately built scoped portal is now packaged at `/live-staff/`. It does not enable the
owner portal or expose financial/admin endpoints. See `admin/live-staff/README.md` for its
account environment variables, cookie/CSRF model, operations, media validation and tests.
The gateway accepts up to 20 MB only on the exact staff replay-upload routes and includes
Live Staff login in its tighter login-rate bucket. All other body limits remain unchanged.
