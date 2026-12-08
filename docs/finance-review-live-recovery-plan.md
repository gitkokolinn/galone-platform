# Finance review cancellation and Live recovery notifications

Authorized 2026-12-08: implement both approved changes, verify finance before moving to Live, then run combined regression and publish through required repository checks. Do not change production request #155 or real wallets for testing.

- [x] Finance: allow bank-confirmed cancellation of finance-origin, unreceived deposit reviews in one transaction; keep owner-origin reviews, received amounts and uncertain payouts protected. Persist original operation identity, current review version, audit and bilingual rejection notification. Align buttons with permissions; no required handwritten note.
- [ ] Live: detect an actual playing Live -> outage -> stable playing recovery during the current game session. Require betting open before notifying, ignore ordinary loading, user network faults and first start, deduplicate one incident, expire/cancel stale deliveries, and link to play with existing branding and Myanmar/Chinese copy.
- [ ] Combined API, browser, builds, required CI, deployment and read-only production verification.

Finance validation: 19 real disposable API checks passed, including duplicate operation identity, two phones, owner-origin protection, received/edited amounts, withdrawal reservations and atomic rollback when inbox insertion fails. Browser case 30 passed at 390px and 1440px: no mandatory note, bank check required, one POST after a lost acknowledgement, unchanged wallet and protected owner/received reviews.
