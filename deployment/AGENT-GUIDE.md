# Agent Center benefits and referral progress

The existing About/rules tab and shared public Agent Guide now display three benefit cards, the full eleven-stage reward table, qualification rules, and conditional reward wording in Myanmar and Chinese. Authenticated Agent Center adds the owner's live progress and reuses its existing referral link and copy handler. Native sharing appears only on supporting browsers. Other tabs, labels and code/link compatibility remain unchanged.

## Authoritative rules and eligibility

`api/src/services/agentProgram.js` supplies both the displayed program and the actual existing commission rates: direct 2%, second-level 1%. Existing award/revoke behavior is preserved, including cancellation/refund reversal.

A milestone-qualified player must be a direct invitee, have at least 10,000 in completed deposit-request principal (excluding bonuses, pending or cancelled deposits), and have a settled one/two-animal bet on a closed drawing with real results and no refund. Registration alone, second-level invitees, pending bets and refunded bets/drawings do not qualify. Multiple completed deposits can satisfy the cumulative threshold.

Milestone increments at 5/10/20/30/40/50/60/70/80/90/100 players are 10,000/10,000/15,000/20,000/25,000/30,000/30,000/35,000/35,000/40,000/50,000, totaling 300,000.

## Rewards and safety of repeated requests

Opening the authenticated About tab sends an owned, bearer-authenticated `POST /agent/milestones/:user_id`. It reconciles all currently earned stages into pending rewards in the existing bonus center. A user row lock, per-user/threshold primary key, and one transaction across bonus, milestone and notification records prevent duplicate rewards across retries and concurrent requests. Refreshing does not pay a stage twice. No balance is credited by opening the section; users collect their pending rewards through the existing bonus claim endpoint, which prevents repeat claims and retains the existing withdrawal requirements. Earned milestone records are permanent; there is no new reversal or expiry policy.

`GET /agent/program` exposes public rules; `GET /agent/progress/:user_id` exposes only the authenticated owner's count/next stage/reward status without granting rewards. No phone numbers or individual deposit/bet records are returned by these new routes.

The additive `20261119-agent-milestones.sql` migration runs before the production API starts. No existing account, referral, reward or financial record is rewritten. Normal deployment backup and rollback apply. No payment configuration or outside-game redemption capability changes.

## Verification

- User TypeScript/Vite build: PASS.
- Isolated API suite: 68/68 PASS.
- Database fixtures verify registration-only, incomplete/insufficient deposits, pending/refunded bets, refunded drawings, and second-level exclusions; 43 -> 50 with 7 remaining and 30,000 next reward; all 100 players -> 11 rewards totaling 300,000.
- Five concurrent reconciliation calls issue each stage once. Existing claim succeeds once and rejects a repeat, crediting the normal balance under existing rules.
- Existing 2%/1% commission helper and reversal verified against the program.
- Real disposable DB -> browser progress; all eleven rows, copy/native sharing, both languages, 320/390/768/1440 widths, public guide, partial-failure retry and unchanged roster: PASS.
- Production browser checks use real GET data and intercept reconciliation POSTs, avoiding new production rewards during verification. No production dummy accounts, bets, deposits or withdrawals are created.

## Target-first presentation update

Visible brand labels now use ဂလုံးဂလုံး across user, owner and staff interfaces,
page titles, logo alternative text and future system/staff messages. Domains,
API/token identifiers, storage keys and referral links retain their technical
identifiers. No historical user-authored content is rewritten.

Agent Center opens its About/targets tab first, with code and link tools still
available beneath it. Like the VIP screen, it shows the achieved invitation
stage, verified-player count, next stage/target, remaining players and that
target's individual bonus. Eleven selectable stage tiles reveal individual
requirements and rewards. The aggregate reward headline, cumulative total and
full payout table are removed from the public/member guide.

The introduction explains direct and second-level referrals and a four-step
invitation/verification/target/collection workflow. Backend reward amounts,
eligibility, ownership, existing claims and once-per-stage issuance do not change.
Local regression: API68/68, user build, actual DB43/50 with7 remaining, all eleven
individual stage selections, no aggregate total in either locale, copy/share,
error/retry and four viewport widths PASS.
