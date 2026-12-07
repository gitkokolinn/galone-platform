# Account access bans and signup review

The new access ban is independent from the existing login freeze and accounting review. It updates `users.access_ban` and its monotonic version without changing `auth_version` or closing the player's socket. Logged-in players retain their balance/history, notifications, password changes and customer service. Player money/bet/reward mutations are rejected by authentication and by locked wallet checks. Existing financial records, settlement and balances are preserved.

Main admin can apply/release all bans, manage registration rules and decide signup applications. Finance staff can apply bans with the same bilingual reasons and explicitly selected observed device/IP evidence; they can release finance-origin bans only. A main-admin ban cannot be replaced or released by finance. Customer service can see and escalate the restriction. Finance ban decisions use separate durable operation receipts and finance audit rows; signup approvals and rule releases remain main-admin only. The account action lives in the existing player action dropdown. Signup applications are under **Other management → Account signup permissions**. Ban release and device/IP rule release are separate, audited actions.

Prewritten MY/CH reasons cover device/reward linkage, shared-network review, reward-policy violations and identity review. Custom reasons require both languages. The reviewer's internal note is stored in the admin audit, separate from the public reason. Network sharing alone is described as requiring review, not proven fraud.

## Signup permissions

An admin can select observed browser records and exact trusted client IP addresses belonging to that player. These become signup-review rules. Rules affect new signups; they do not automatically ban other existing users on the same network. IPv4-mapped and IPv6 addresses are canonicalized. Forwarded headers supplied directly by a client are not used as the new rule identity.

A matching visitor sees a localized review screen and submits only a name and phone. No password, player account or welcome reward is stored while pending. Applications deduplicate by browser and normalized phone, and application creation/status reads are rate-limited. A private reference is linked to that browser's guest customer-service identity when they open customer service. Staff can see the related application but cannot approve it.

An approval is valid for 24 hours and one signup, tied to the reviewed browser, normalized phone and name. It snapshots matching rule IDs/revisions; new or revised rules require another review. Status checks observe a changed client address with a new application version so a new blocked network cannot leave the applicant stuck on an old address. An unusable unexpired grant returns to pending review; it never gains broader permission. It does not whitelist a whole network. The admin explicitly chooses whether a verified new person may receive the welcome reward; this checkbox defaults off. Without that permission, no registration bonus row is created and the welcome-claim gate is skipped. An occupied browser's original registration ownership remains intact after an approved exception.

Rule changes, decisions and account creation serialize through a short database mutex. The signup transaction rechecks the current rules/device/grant, creates the player and eligible welcome reward, and consumes the grant atomically. Password hashing happens before that lock. Concurrent use cannot create two accounts or duplicate the welcome reward. Owner mutations have a durable nonce/response record, body fingerprint and expected state version; response-loss retries replay the same operation.

The player UI merges ban decisions by version, receives private socket updates, falls back to canonical user reads, and handles 403 access-ban responses without treating them as logout. A ban suppresses welcome/push prompts and replaces financial/game screens with a compact contact screen. Read-only routes remain available. Customer-service chat stays available with the existing session.

## Identity limits

The device identifier is a signed first-party browser cookie, not verified phone hardware. Browsers do not expose a reliable Wi-Fi name/MAC address. Clearing cookies, changing browser, VPNs and changing network addresses can change the observed identity. Shared public IPs can include unrelated people. The UI states these limits and requires explicit scope selection and manual review; no hardware-level or whole-Wi-Fi guarantee is made.

## Validation and release

- `testing/account-access.test.mjs`: state independence, public/private reason separation, allowed routes, stale versions, exact IP normalization and grant expiration/rule revision binding.
- `testing/account-access-ui.cjs`: compiled MY/CH member/guest flows at 390/320px, retained login, customer service, reload, late events, password-free application, approved signup, owner reason preview and explicit device selection, and signup decisions without a default bonus.
- `api/testing/account-access.test.js`: disposable MySQL and local API/socket tests for session preservation, direct mutation rejection, untouched balances/review flags, private/deduplicated applications, guest linkage, owner-only decisions, nonce replay, scope release and concurrent one-use reward allocation.
- Required CI includes all five builds, browser suites, these new contracts and API tests. Production verification uses health/static assets only; it does not ban real players or submit real applications.

All schema changes are additive. Database backups include the new rules, applications, decisions and operation receipts.

## Finance staff controls

Finance: Players → account details → Account → Account restrictions → Account Ban. The form previews both languages, requires a private note and allows explicitly selected observed browser/IP evidence. New rules require main-admin approval of future signups; they never approve applications or allocate a welcome bonus. Existing login, customer-service access, balances and separate accounting restrictions remain intact. Releasing a finance-origin ban does not release its device/IP rules. Owner-origin bans remain owner-only.

Finance nonce receipts are stored in `finance_access_operations`, separate from owner nonce receipts; audit records identify finance staff rather than an unrelated admin with the same numeric ID. Rule creator/updater namespaces distinguish finance and owner identities. Both operation data and existing rules are covered by the normal database backup/reset classification. Browser regression checks include a lost response, closing/reopening the form, replaying the same nonce and preserving the owner boundary.
