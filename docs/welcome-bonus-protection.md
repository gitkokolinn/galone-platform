# Welcome reward protection without SMS OTP

The reward remains 2,000 MMK, with existing wagering/withdrawal rules. Normal
visitors with complete browser hints and no related recent activity register and
claim directly. Protection does not ban accounts, log people out, freeze funds
or deduct an existing balance.

## Decisions

A claimed welcome reward on the same signed first-party browser, or another
claimed welcome reward on the same account, denies a new claim. The original
signup browser is retained when someone switches browsers before claiming. A
denial persists across further browser changes. Explicit consumed owner signup
approvals with `allow_bonus=true` retain the legitimate new-person exception;
they cannot allocate a second welcome reward to the same account.

Coarse OS family, screen dimensions, touch capability and time zone are optional
passive hints. Only a purpose-specific HMAC is stored, not raw hints, canvas,
fonts or a claimed hardware ID. Trusted canonical IPs are separately hashed.
Browser brand is excluded so recent similar-phone activity in different browsers
can request a step-up check.

Missing/malformed hints, similar browser/network observations, or three other
recent welcome registrations on a network request CAPTCHA. These signals NEVER
deny a bonus by themselves. Genuine people with identical phones on shared
Wi-Fi remain eligible after self-service verification. Changing network/hints at
claim time does not erase the signup observation. Equivalent IANA time-zone
aliases (Rangoon/Yangon) are canonicalized on the server. Shared payout accounts and
winning/losing patterns alone are not treated as proof of abuse.

**Limits:** private browsers expose no reliable physical-device ID. A person who
solves CAPTCHA manually and uses fresh browser identities can still receive
rewards. This reduces automated/burst abuse; it does not establish one human per
reward. CAPTCHA does not prove phone ownership or personal identity.

## Challenge and traffic limits

The built-in five-digit image CAPTCHA needs no provider account or API key. It
is a lightweight bot deterrent. Only raster PNG reaches the browser; answers are
HMACs. Myanmar, Chinese digit characters and full-width digits are normalized.
Challenges expire after five minutes, with at most five incorrect answers. A
solved proof binds to the browser and registration or exact player/bonus claim.
Proof consumption and the account/reward mutation share a SQL transaction.
Rollback restores the proof; browser/purpose changes, expiry and replay fail.

MySQL counters are shared across workers/restarts. Initial thresholds:

| Action | Per signed browser | Per canonical network |
| --- | --- | --- |
| Signup / welcome claim attempts | 12 / 10 minutes; claims also scoped by player | 60 / 10 minutes, per action |
| Challenge checks / generation | 30 / 10 minutes | 240 / 10 minutes |
| Answer submissions | 25 / 10 minutes | 240 / 10 minutes |

Exceeded limits return 429, `Retry-After` and localized countdowns; expiry is
automatic and creates no ban or approval request. Very busy shared networks can
temporarily hit a traffic limit. These are starting safeguards to tune against
observed traffic. Storage failure stops the protected money mutation before
credit rather than silently allowing it.

## UI, audit and retention

Signup and mandatory welcome claim request verification only when needed. MY/CH
UI supports refresh, wrong/expired answers, network errors and countdowns. A
denied reward shows an explanation, support link and continue action. Pending
verification permits customer-service access while the game still requires
completion of the welcome flow. Claimed
history and balances are preserved; other reward types are unaffected.

Main admin → signup permissions contains a collapsed, owner-only automatic
decision log with filters, pagination and strong-evidence account links. Routine
CAPTCHA does not create an admin approval queue or notification spam. Existing
signup approval/customer service handles exceptions.

Reward associations remain for the account lifetime. Expired counters/challenges
and decisions older than 90 days are cleaned in bounded batches at startup and
hourly. Tables are included in reset classification and DB backups. Deployment
does not bulk reclassify historical bonuses or accounts.

## Tests

`api/testing/welcome-protection.test.js` uses raw HTTP and real disposable MySQL
for normal users, private identities, browser changes, five users on shared
Wi-Fi including identical phones, omitted hints, answer secrecy, wrong/expired
CAPTCHA, browser/purpose binding, concurrency, rollback, durable denials,
duplicate welcome rows, owner exceptions, limits and audit access.

Ordinary domain API tests prepare solved challenges directly in the guarded
local DB and isolate their rate budgets. No production header, endpoint or
environment flag bypasses verification. Abuse tests use raw requests and real
limits independently of that fixture.

`testing/welcome-protection-live.cjs` runs compiled UI in real Chromium/Firefox
private contexts against the local API. A deterministic matching CAPTCHA image
and answer are installed directly in the guarded test DB. Cookie handling,
verification, proofs, reward credits and balances stay real. It tests MY/CH,
shared Wi-Fi, phone layouts and a failed-connection retry. Browser emulation is
not a physical-device field trial or a measured real-world fraud detection rate.

No production player, bonus, payment, ban or review mutation is used in tests.
