# Dedicated GALONE testing bot

Railway project: `galone-owner-testing`, environment: `testing`.
Service: `telegram-test-bot` (`cb5ba7a4-9e08-480c-94e2-78aec670dc0e`).
Bot username supplied by owner: `@galone_test_control_bot`.

The service runs `hosting.mjs`. `/health` reports `standby` until the bot token,
shared backend key, four distinct testing groups, and explicit sending switch
are configured. In standby it makes no Telegram requests. No public domain is
needed for Telegram long polling.

## Current owner workflow

The new token is installed privately in Railway, and sending is enabled only for
the four configured testing groups. Use the control group's updated keyboard or
send `/start@galone_test_control_bot`. Send a trusted YouTube link directly to
connect it. Never post the token in Telegram or source files.

## Infrastructure requirements

Deploy the testing backend's `/api/staff` routes and configure a fresh random
`STAFF_API_KEY` of at least 32 characters on backend and bot. Check connector
access and use one bot replica only. BOT_STATE_DIR is `/data/galone-test-bot`, on the mounted bot volume.
Startup prepares its ownership and drops to uid/gid 1000; state saves use an atomic rename. Do not
copy legacy tokens, database credentials, or production group IDs.

Every staff action checks the actor's current Telegram group membership via
`getChatMember`. Only human group owners or administrators qualify, within
the relevant configured group. A failed lookup denies the action. No user ID
allowlist is required. Dedicated connector authentication is mandatory; its
deposit-edit approval may attest the live Telegram admin check. Legacy routes
retain their existing supervisor restrictions.

Run `npm test` for parsing and authorization checks. Those tests make no real
Telegram calls. Group access and welcome delivery were verified. The enabled deployment logs
confirm connection to Telegram and the isolated backend. Human command testing
remains available to the owner.

## Telegram YouTube controls

Owner preference: control YouTube from the Telegram control group; an admin web
page is not required for this workflow. Keep public owner-portal access disabled
unless separately needed.

In the configured control group, a verified human Telegram admin can:

- Send `https://www.youtube.com/live/Hz1cNNgtLtM` directly, or
  `/live https://www.youtube.com/live/Hz1cNNgtLtM`, to set and resume the player.
- Use `YouTube Live ချိတ်မည်` for instructions.
- Use `Live ရပ်မည်`, `Live ဖွင့်မည်`, and `Live အခြေအနေ`.
- Send `/start@galone_test_control_bot` after deployment to refresh the keyboard.

The existing `ရပ်` command still closes betting. Stream changes do not open bets,
change payments, or create a round. After a timeout pauses the game, staff must
explicitly restart it before resuming Live. Only trusted HTTPS YouTube URLs are
accepted. Actor, URL and status are audited in the testing backend.

Backend `/api/staff/live` and the bot update deploy together. The owner approved
a one-time testing reset; the database and bot now each use durable storage.
Local tests passed: six bot tests (including live command permissions) and two
staff connector tests (including real database stream changes and pause guard).
No real Telegram group messages were sent while testing this addition.


## Updated Staff round controls

Visible keyboard: one `ပွဲစတင်မည်` control for start/restart;
`လောင်းကြေးပိတ်မည်`; `အလုံးစဆွဲမည်`; `ရလဒ်ထည့်မည်`;
separate tilted-dice/manual cancellation; finish for the day; YouTube link help,
Live pause/resume; one combined `ပွဲအခြေအနေ` control and `အသုံးပြုနည်း`.
Legacy text aliases are accepted only to keep already-sent keyboards working.
The control-group administrator slash menu contains `/start`, `/help`, `/live`.

`ရလဒ်ထည့်မည်` opens an inline three-animal picker. Repeated animals are allowed.
The same initiating admin reviews and confirms; another admin cannot submit that
draft. Drafts and inline draw/restart buttons are bound to the exact drawing ID.
A stale button cannot affect a newer round. Plain three-animal text is still
accepted as a shortcut. No result is settled until an explicit confirmation or
an intentional three-animal text command.

The server owns the original 89-second betting deadline and atomically stores
close notices. Staff notices cover opening, closing, drawing, results, refunds
and finishing. They contain no winner lists. The durable bot state checkpoints
control/admin recipients separately before advancing its event cursor. A retry
after one group fails skips recipients already saved as delivered. As Telegram
has no message idempotency key, an unknown send outcome can still require review;
financial settlement itself remains guarded against repeats.

Explicit restart resumes the saved YouTube link and clears stale announcement /
pause state. If no link is configured, the opened notice explains what to do.
User results display for ten seconds, independent of personalized payout latency.

### Tilted-round replay

In the testing control group, verified group administrators can press
`အံစောင်းဗီဒီယိုတင်မည်` for instructions, then send:

`/replay 12 https://youtu.be/Hz1cNNgtLtM?t=90`

Replace 12 with the actual tilted-round number and use its recorded YouTube
video/archived Live link. Optional `t=90`, `t=1m30s` or `start=90` is preserved.
This attaches a replay to that round; it does not change the current Live.
Manual/timeout cancellation and normal results cannot receive a replay through
this command. Clips are not recorded automatically. Until a valid recording is
attached, the player sees an explicit not-yet-uploaded message. YouTube must make
the recording available and allow embedding for actual playback.


## 14 November 2026 usability and readiness update

Main keyboard has five rows. `Live နှင့်ဗီဒီယို` opens the Live/replay submenu;
old text aliases remain accepted. Slash command menus are scoped to each testing
group's administrators. `/start` refreshes the keyboard. Cancellation and day
close require a confirmation bound to the initiating admin, prompt and round.
Result picking supports undoing the last animal before selecting all three.

Wallet request cards label amount, method, account holder, number, transaction
reference and status; currency is ကျပ်. Buttons guide an admin through a reply
prompt and a separate final confirmation. Myanmar digits are accepted. Deposit
credit is never applied just by entering an amount. Withdrawal confirmation must
only be used after staff manually transfers funds through their payment app;
the bot does not perform that transfer. Rejecting releases the held user funds;
`မလုပ်တော့ပါ` or `/cancel` only stops the current staff workflow. Own withdrawal
claims can also be released from a refreshed request card after a draft expires.
Legacy +amount/-amount replies still work but now require final confirmation.

Drafts are actor/message/request-bound, expire after ten minutes, and amounts
are re-read before committing. Claim conflicts are checked by result code, not
only HTTP success. Original cards refresh after completion/rejection. Saved
Telegram receipts are reused if recording the message in the API needs retrying;
an unknown outcome during the send itself still cannot be made exactly-once.
A failed card edit does not stop other requests or round polling. Link previews
are disabled so YouTube links do not expand into distracting large cards.

`/health` is process liveness. `/ready` is 200 only after the bot has recently
connected to Telegram and the testing backend (120-second freshness window).
A corrupt state file fails closed rather than silently resetting saved state.
Run `npm test`: parsing, group authorization, drafts, stale/foreign buttons,
wallet confirmation and mocked full dispatcher are covered without Telegram
network requests. The API's `testing/telegram-wallet-flow.test.js` verifies the
UI -> connector -> actual local ledger using isolated dummy funds.

## 15 November 2026 — Additional testing group registration

Three optional destinations were added at the owner's supplied message links:

- `TG_SYSTEM_GROUP_ID`: `-1004330567869` — system incident destination.
- `TG_USER_CONTROL_GROUP_ID`: `-1003952961999` — account administration destination.
- `TG_REPORT_GROUP_ID`: `-1003932519786` — accounting report destination.

These are registrations only: no daily report generation, new account mutation,
new broadcast campaign or automatic incident delivery was enabled in this change.
Their `/start`, `/help` and `/id` commands are group-admin-only and explicitly
state that functional workflows are not yet enabled. They have no payment or
round-control keyboard; copied callbacks cannot acquire another group's role.

Optional IDs must be valid and distinct from every other group; malformed or
colliding configuration fails closed. Existing four-group configurations remain
supported. Command menus refresh when the group mapping changes, without resetting
the bot's existing offsets, recipient receipts or workflow state. Only the bot
service is deployed; website/backend and business rules are unchanged.

## 15 November 2026 — Current tilted-clip workflow (dummy-money simulator only)

After a control-group admin confirms `အံစောင်း`, the persisted round notice asks
staff to reply with a recorded MP4 video. Native Telegram videos/video notes and
MP4 documents are supported (20 MiB maximum; five minutes maximum). Any currently
verified human administrator of that control group may provide the clip. A reply
to the current prompt or a `/clip <round>` caption binds it to the round; an
uncaptioned video is accepted only for the one current waiting tilted incident.
Old-round prompt IDs/captions and messages predating cancellation are rejected.

While waiting, all round start/restart paths are blocked centrally, including
manual buttons. The bot checks that the staff API reports environment=testing
and real_money=false before downloading any clip. The API also requires the
existing GALONE_TESTING guard. Raw Telegram download URLs/tokens are never stored
or exposed to browsers. MP4 duration and an H.264 video track are inspected from
the uploaded bytes; original file names and client-supplied durations are unused.

The website receives a same-origin, seekable video URL and switches its Live
area to the evidence clip for guests and members. Playback starts muted where
browser autoplay permits it; native controls let viewers turn on sound. The
server displays it for its actual file duration plus a three-second startup
buffer, then starts the next simulator round. It does not wait for every client
to acknowledge playback; late/slow/paused viewers retain the history replay.
Day-close and pause requests still take precedence over automatic continuation.

The gate/timestamps are stored in MySQL and video files under
TEST_MEDIA_DIR, or <TEST_DATA_ROOT>/.testing-media/replays. Testing hosting uses the
existing persistent /data volume. No new storage service was provisioned. Source
uploads exclude .testing-media. Repeated uploads cannot reset the display window.
Legacy YouTube replay linking remains available for historical tilted records,
but cannot satisfy or bypass a current waiting clip requirement. Manual and
timeout cancellation keep their existing behavior and do not require this clip.
