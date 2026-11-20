# Account, private chat files and launch audit — 20 November 2026 (Myanmar time)

This release improves the existing application and support portal. It does not
change commission rates, reward thresholds, VIP rates, payment rules or session
revocation policy. All financial write checks use the guarded local disposable
database. Production verification uses authenticated reads and browser mocks for
write actions; no test payments, bets or rewards are created in customer data.

## Changes

- The account page groups identity, balances and contact/joined details in one
  overview. It retains VIP, rewards, activity, referrals and security/help, with
  expandable history and referral details. Duplicate deposit/withdrawal shortcuts,
  pending-payment tiles and the withdrawal-readiness card are removed; the existing
  payment pages remain the dedicated place for those actions. Account refresh no
  longer fetches withdrawal eligibility. Responses remain scoped to the signed-in
  account, and the existing AG code/link is retained.
- Daily account totals follow Myanmar midnight, including the UTC date crossover.
  Completed deposits/withdrawals use completion time, rather than request time.
- Players and authorized support staff can send one image or document per message,
  with an optional caption. Supported extensions: JPG/JPEG, PNG, GIF, WebP, PDF,
  UTF-8 TXT/CSV, DOCX, XLSX and ZIP. Limit: 10 MiB; images at most 25 megapixels.
  Image previews, filename/size, downloads and retry are available on mobile.
- Files are private authenticated downloads, never public static URLs. The owning
  player and support staff can read them; existing staff assignment and CSRF rules
  still control replies. Owner oversight retains its existing read-only role.
  Content type/signature and image dimensions are checked; active SVG/HTML and
  executable extensions are rejected. Documents download as attachments.
- Concurrent retries acquire an exclusive conversation lock immediately, avoiding
  duplicate-key shared-lock upgrades that could deadlock. Eight rounds of five
  simultaneous sends verify one message per request ID without failures.
- Transactional metadata and stable message IDs prevent duplicate sends after a
  lost acknowledgement. Rejected/duplicate files are removed only after confirming
  they are unreferenced. An uncertain commit retains bytes to avoid data loss.
- Private file storage persists under the existing data volume and is included in
  the encrypted full runtime archive. Ordinary API routes retain their smaller
  body limit; only attachment uploads receive the larger limit.

## Validation

| Area | Evidence |
| --- | --- |
| All interfaces | User, owner, live, finance and support production builds pass |
| API and business rules | 77 guarded checks pass, including real SQL transactions |
| Agent rewards | Direct 2% / second 1%; refund reversal; qualifying direct players; concurrent issuance/claim; current 43/50 target; 100→110→120 continuation; historical grants retained |
| VIP and daily reward | All five level thresholds; updated-level rate; concurrent approval pays once; second same-day deposit has no extra daily reward; deposit principal alone adds turnover |
| Cashback / reward claims | Settled loss minus promotional credit; refunds/pending excluded; repeated generation and concurrent claims credit once; cashback adds no turnover |
| Finance | Player requests reach staff; duplicate approval, holds, amount checks, ownership, completion/cancellation, ledger and permissions |
| Owner | Staff roles, freeze/revocation/password reset, limited-admin isolation, reports, support oversight and audit |
| Live / game | Round lifecycle, exact refunds, replay/video bounds, broadcasts, camera conversion and clock/round display |
| Authentication | Five account types retain sessions; old player deadlines migrate; real revocation remains enforced; temporary service errors retain login |
| Chat API | Actual bidirectional file bytes/history, cross-player denial, CSRF, other-staff assignment, concurrent retries, type/size limits and private permissions |
| Chat browser | Actual player/staff photo and document sends, download contents, reload, lost-acknowledgement retry without duplication, 320/390/768/1440px layouts; no JavaScript errors |
| Account browser | Real profile/code data, Myanmar/Chinese labels, four widths; no JavaScript errors |
| All portal browser | Five portals, 320–1440px, owner subpages, finance popup, sound controls and staff recovery from simulated 503 |
| Language contracts | 1,218 keys per language; matching interpolation values; no missing static labels, corrupted replacement characters or mixed Myanmar/Chinese strings; intentional empty suffixes retained |
| Edge delivery | 13 static/notification/localization checks; 2 MiB upload through gateway and byte-exact download; ordinary oversized body rejected |
| Recovery / bot | 7 deployment recovery checks; 31 bot checks; private file archive extraction and encrypted archive integrity verified |

## Reproduction and release limits

Run `npm test`, `npm run build`, `python3 deployment/test_deploy.py`,
`node --test testing/static-serving.test.mjs testing/notification-delivery.test.mjs testing/localization-contract.test.mjs`,
and `npm --prefix staff-bot test`. Against an isolated local gateway and database,
`PREVIEW_URL=http://127.0.0.1:4173 npm run test:profile-chat` runs the new browser flow;
existing `npm run test:readiness` checks all five portals. Testing credentials come
from the local test environment; Chromium is required. Build a gateway bundle with
`VITE_PUBLIC_PREVIEW=true`.

Browser checks use Chromium emulation, not every physical iOS/Android device.
File validation does not replace antivirus scanning. No external bank transfer,
continuous load soak or new push-device permission grant is implied by this audit.
Previously measured VPS capacity/recovery evidence remains documented in
LAUNCH-READINESS.md and RECOVERY.md. Operational receiver configuration remains
owner-managed as previously requested. The audit supports release of the tested
flows; it is not a claim that all possible future failures are impossible.
