# Agent Link + Agent Code review (points only)

This branch integrates the feature into the existing React registration pages,
registration modal, Fastify registration controller and Agent Center. It is not
a separate demo. The owner has confirmed balances are non-redeemable sample points
and explicitly approved production activation of Agent Link/Code only. The new
controls label that property clearly. Both approved testing and production
runtimes support the feature; invalid runtime configurations remain rejected.

Production startup applies the additive registry migration and backfills missing
agent codes before the API starts. Existing accounts, referrals, balances, VIP,
bonus and payout rules are preserved. Normal deployment backup and health-check
rollback continue to apply.

## Changes

- `agentCodes.js`: ASCII input normalization, random `AG` codes, database-backed
  uniqueness, concurrent allocation retry and legacy numeric resolution. A code
  stays reserved in `agent_referral_codes` after its user disappears because
  there is no cascading foreign key. Public links contain no phone or name.
- The additive SQL migration creates that registry. The guarded migration runner
  assigns missing codes to existing agents. Re-running it preserves their codes,
  existing `inviter_id` / `second_inviter_id` and roster. New local registrations
  receive a code in the same transaction; existing legacy invitees still promote
  the inviter exactly as before.
- `/agent/code/:user_id` requires authentication and ownership. Agent Center shows
  the code and `/register?ref=CODE` link, separate copy actions, selectable fallback
  text and a retry path. Both referral methods populate the existing roster.
- Both registration forms accept an optional code. `ref` and legacy `invite`
  queries prefill one field, retained across login, register and reload in the
  same tab. Manual changes survive switching pages. The pending code is cleared
  only after successful registration. Invalid codes fail without fallback to a
  different inviter.
- Existing username/phone uniqueness prevents re-registering the same account
  with a second inviter or its own code. Referral attribution is written only at
  registration. This does not identify one human using several separate accounts.

No commission amount, bonus rule, VIP level, payout handler or existing referral
relationship is changed. No new reassignment endpoint is introduced. There is
currently no supported public or admin API in this change for rewriting a
player's inviter. Any future admin reassignment must be separately reviewed with
explicit authorization, a reason, transactional ancestry updates and an audit
record; direct unaudited SQL edits are not a supported workflow.

## Local setup and verification

Use the disposable loopback `galone_test` database and existing testing env only.
Never copy production credentials into this branch.

```sh
npm --prefix api ci
npm --prefix user ci
(cd api && node migrations/apply-agent-codes.mjs)
(cd api && PORT=4010 npm start)
(cd api && AGENT_TEST_API=http://127.0.0.1:4010 node --test testing/agent-codes.test.js)
VITE_PUBLIC_PREVIEW=true npm --prefix user run build
```

For the browser check, serve the resulting user build through the existing local
preview gateway with `PREVIEW_API_PORT=4010`, e.g. port4194. Then run:

```sh
AGENT_PREVIEW_URL=http://127.0.0.1:4194 AGENT_TEST_API=http://127.0.0.1:4010 node testing/agent-codes-browser.cjs
```

The browser script rejects remote targets and checks the API is local testing
with `real_money=false` before creating any dummy accounts. It checks phone-sized
registration, code/link prefill, login/reload retention, invalid-code recovery,
successful attribution, both copy actions, a combined roster, the existing modal
and 320/390/768/1440 widths. The API test also checks optional codes, lowercase,
legacy numeric links, ownership denial, duplicate/self-account rejection,
concurrent stable allocation, preserved migration data and reserved orphan codes.
The new API group is included in the regular isolated CI suite.

## Scope

Only Agent Link/Code and its additive production migration are authorized. This
change does not alter financial routes, runtime currency flags, reward rates,
VIP rules or payout behavior.

## Review evidence

- User build and TypeScript: PASS.
- Full isolated API suite: 66/66 PASS.
- Browser integration script: PASS, including both forms, invalid recovery, clipboard, shared roster and four viewport widths.
- Initial review did not change production; subsequent activation is explicitly owner-approved.

![Mobile registration](screenshots/agent-code-mobile.png)

![Existing Agent Center](screenshots/agent-code-dashboard.png)

## Short codes

Agent Center now displays six-character codes such as `AG7K2M`. A separate
additive short-code registry preserves every historical long code and shared
link. Existing agents receive a short code during startup; other existing
accounts receive one when opening Agent Center. Both code formats resolve to
the same original inviter and roster. Codes stay unique and reserved after
account removal. No referral relationships or reward rules are rewritten.

## Sequential numeric codes

Current display codes use AG001, AG002, … AG999, AG1000 and continue growing.
The additive auto-increment registry assigns stable unique numbers, skips any
number already reserved by a historical code and never renumbers accounts.
Both previous registries remain aliases. Concurrent allocation can leave gaps;
numbers are identifiers, not a count of agents. Attribution and reward rules
remain unchanged.
