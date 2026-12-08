# Finance review cancellation and Live recovery notifications

Authorized 2026-12-08: implement both approved changes, verify finance before moving to Live, then run combined regression and publish through required repository checks. Do not change production request #155 or real wallets for testing.

- [x] Finance: allow bank-confirmed cancellation of finance-origin, unreceived deposit reviews in one transaction; keep owner-origin reviews, received amounts and uncertain payouts protected. Persist original operation identity, current review version, audit and bilingual rejection notification. Align buttons with permissions; no required handwritten note.
- [x] Live: detect an actual playing Live -> outage -> stable playing recovery during the current game session. Require betting open before notifying, ignore ordinary loading, user network faults and first start, deduplicate one incident, expire/cancel stale deliveries, and link to play with existing branding and Myanmar/Chinese copy.
- [ ] Combined API, browser, builds, required CI, deployment and read-only production verification.

Finance validation: 19 real disposable API checks passed, including duplicate operation identity, two phones, owner-origin protection, received/edited amounts, withdrawal reservations and atomic rollback when inbox insertion fails. Browser case 30 passed at 390px and 1440px: no mandatory note, bank check required, one POST after a lost acknowledgement, unchanged wallet and protected owner/received reviews.

Live validation: seven disposable-database scenarios passed, including actual iframe-ended auto-pause, stale source rejection, durable outage recovery, per-device deduplication, multilingual branding, protected account exclusion, day-end cleanup, delivery expiry and atomic queue rollback. Cross-origin mobile browser checks passed for trusted playback, buffering, offline state and refresh observer replacement.

Local combined API regression: 297 checks passed before adding the final explicit auto-pause/day-close scenario; the final focused Live suite passed all seven cases. All five production interface builds and compression completed. Required PR/main checks and deployment remain pending.
