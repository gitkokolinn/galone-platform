# Agent Link + Agent Code review (points only)

This branch integrates the feature into the existing React registration pages,
registration modal, Fastify registration controller and Agent Center. It is not
a separate demo. No main-branch push, live deployment or production DB migration
is authorized. The feature is restricted to the existing `GALONE_TESTING=true`
runtime and rejects activation when `GALONE_APP_MODE=production`. The new UI
identifies the balance as non-redeemable sample points. Existing numerical links
retain their existing behavior outside that runtime; opaque code lookup and the
new owner endpoint are disabled there.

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

## Review limits

The production-state runtime remains unchanged and the new feature is disabled
there. Approval of this PR is not approval to migrate or deploy a live database.
No real payment, message, gift or payout was performed by these checks.

## Review evidence

- User build and TypeScript: PASS.
- Full isolated API suite: 66/66 PASS.
- Browser integration script: PASS, including both forms, invalid recovery, clipboard, shared roster and four viewport widths.
- Production/main source and production DB: unchanged.

![Mobile registration](screenshots/agent-code-mobile.png)

![Existing Agent Center](screenshots/agent-code-dashboard.png)
