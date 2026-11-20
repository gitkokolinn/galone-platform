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

## Single-goal Burmese explanation and continuing rewards

The latest owner-approved schedule counts 2,000 per qualifying direct player for
players1–100, then3,000 per newly added qualifying player from101 onward. Rewards
are issued in target batches:5/10 ->10,000 each,20/30/…/100 ->20,000 each,
110/120/… ->30,000 each. There is no reset or final target at100. Commission2%/1%
and the completed-deposit/settled-non-refunded-play qualification remain unchanged.

The interface displays only the current goal, its reward, the actual count and
remaining people. Stage numbers, stage selectors and future-target lists are
removed. Past pending/claimed awards have their own collapsible history.

Myanmar copy explains invitations, qualifying players, actual wagering amounts,
commission examples, deposit confirmation and reward collection without Bet,
Verified Player, Target, Bonus, Commission or Deposit jargon. Chinese support is
retained. New reward descriptions and Myanmar notifications also use plain Myanmar.

Already issued awards (including pending rewards) and their historical amounts
are honored, without rewriting, clawback or duplicate re-issuance. The revised
amounts apply to targets not yet issued. No database migration is needed because
the existing unique per-user/target ledger supports continuing targets.

Validation covers43 ->50/7/20,000;99/100/101/109/110 boundaries;130 ->140;
first100 total200,000 for new accounts; continuing rewards; concurrent duplicate
protection; legacy-amount preservation; existing bonus claims; single-goal UI,
Myanmar vocabulary, history, public introduction, four widths and error retry.

## Earnings examples and gift-card target presentation

The public page is now titled “အေးဂျင့်လုပ်ပြီး ငွေရှာနည်း”. The per-player
2,000/3,000 explanatory paragraph is removed from both guides and locale bundles;
actual reward rules are unchanged. The current target and its actual award stay
visible in a gift-card design with a larger amount, count/remaining indicators,
progress and the existing claim/history workflow. The public page avoids a
duplicate guide heading.

A new server-rate-driven illustration distinguishes a 10,000 starting deposit
from cumulative eligible wagers across repeated plays. Examples use 100,000 and
1,000,000 of eligible wagers, displaying direct2% and second-level1% separately.
Win/loss is not the calculation base; cancelled/refunded play remains excluded.
A local-state selector models five direct invitees each wagering100,000 or200,000
in a day: aggregate500,000/1,000,000 -> direct commission10,000/20,000. These are
explicit assumptions, not a claim that a 10,000 deposit guarantees either wagering
volume or daily income. No wagering action is initiated by the illustration.

Validation: user TypeScript/Vite build PASS; browser actual43/50/7/20,000, removed
rate paragraph, example selector and arithmetic, gift card, history, MY/CH,
320/390/768/1440 widths, boundary snapshots100/101/109/110, public first5 goal,
copy/share, error/retry and retained roster PASS. Backend/payment/eligibility/
commission/reward amounts do not change in this presentation update.
