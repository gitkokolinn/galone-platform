# Live Staff testing portal

Live playback uses the same confirmed-live catch-up policy as the user player.
If fresh, valid YouTube telemetry places a playing live video more than 2.5 seconds
behind its media edge, it seeks to one second behind that edge, at most once
per four seconds. Full metadata is requested every five seconds; reconnects
invalidate old playback evidence. Guest, signed-in and staff players use the
same canonical embed URL without saved DVR positions or playlists.
This corrects accumulated player drift; it does not measure or
remove the encoder/YouTube camera-to-viewer delay. Use YouTube Studio's **Ultra
low latency** broadcast setting and a stable encoder connection for that part.

Normal result submission during resumed YouTube playback, and every tilted
report, are saved in a durable private queue. `LIVE_RESULT_DELAY_SECONDS` defaults to **10** (0–120 allowed). During
this viewing margin, users keep watching Live, betting stays closed, results
remain private, and balances are not settled. Staff see the server countdown;
duplicate submissions/cancellations are rejected. Publication settles exactly
once, then the existing ten-second result display finishes before auto-next.
Restarts resume the stored deadline. Tilted reports close betting immediately and publish/refund after the same margin.
Manual and timeout cancellations/refunds remain immediate.
The margin cannot guarantee alignment on a stalled viewer or a broadcast whose
upstream latency exceeds it; measure the actual broadcast before reducing it.
Disposable legacy API fixtures use `LIVE_RESULT_DELAY_SECONDS=0`; nonzero
queue/concurrency/privacy/boundary cases are covered in `lifecycle.test.js`.

This is a separate Vite entry point, not the owner/financial admin shell. It uses the canonical
round lifecycle, stream and tilted-video services shared by the dedicated testing Telegram bot.
Finance Staff and Main Admin dashboards are not implemented here.

- `npm --prefix admin run dev:live-staff`: http://127.0.0.1:5175/live-staff/ (API port 4000).
- `npm --prefix admin run build:live-staff`: `admin/dist-live-staff`, base `/live-staff/`.
- The testing gateway serves `/live-staff/` independently of the disabled owner portal.
- Set `TEST_LIVE_STAFF_USERNAME` (3–80 ASCII username characters),
  `TEST_LIVE_STAFF_PASSWORD` (at least 16 characters), and `LIVE_STAFF_SECURE_COOKIE=true`
  on HTTPS testing hosting. Use false only on localhost. No default password is provided.
  Startup seeds only this scoped account, preserving balances, rounds and existing accounts.
  Bootstrap does not overwrite an existing managed account; use account management to change credentials and revoke sessions.
- Cookies are HttpOnly/SameSite=Strict, scoped to `/api/live-staff`, with the shared persistent staff-session policy.
  Every request checks the database role, active status and session version. Mutations require
  a per-session CSRF header. Staff/bot/owner credentials are not interchangeable.
- The API returns only live, round and round-event information. There is no wallet, player
  account management, broad admin WebSocket, or shared Telegram connector key in the bundle.
- Normal results automatically advance after the full 10-second display window, using the
  persisted server deadline. Paused/closed-for-today states never auto-start. Tilted clips keep
  their existing video gate; manual cancellations do not use the normal-result timer.
- Round confirmations include the exact drawing ID; canonical transactions reject stale actions.
  Successful/failed operations are recorded in `staff_action_audit` (no uploaded file contents).
- Polling is every two seconds. Controls lock on a failed request or a stale connection.
  Betting-open events are silent. Current-round betting-close events ring once. Persisted
  close time repeats a notification every 10 seconds until drawing starts; persisted draw-start
  time repeats every 20 seconds until a result is submitted. No missed-interval backlog is replayed.
- Users must explicitly enable sound once per page load. Rising/falling WAV cues are generated
  locally, not spoken recordings. Sleep, background throttling, device mute and browser autoplay
  rules can prevent reminders; keep the page active. This is not an OS alarm service.
- The compact YouTube monitor requests muted autoplay, hides native controls, disables keyboard
  controls and pointer input, and enforces mute plus zero volume on ready/unmute telemetry.
  The separate reminder audio remains available. Player state messages must match
  both the iframe window and trusted origin. Stopped/ended/player errors, long buffering, reported non-live video and missing/stale
  telemetry show warnings. “Playing” is not a server-side live-stream health
  guarantee; staff should visually verify the broadcast. External YouTube is blocked in automated
  fixtures; real stream embed permission/playability still needs owner verification.
- Tilted video: same 20 MB / 5-minute MP4/H.264 validation and persistent storage as Telegram.
  The backend, not the browser, holds the next round until the clip deadline.

Verification: `npm run test:live-staff` requires local API and staff Vite servers plus the private
fixture `/workspace/work/hosting-auth/live-staff-login.json`. `LIVE_STAFF_URL` switches to hosted
read-only verification (login, permission rejection, responsive/Burmese-only rendering; no round or
financial mutations). The browser blocks third-party requests in both modes. Do not supply a
production URL. See `VERIFICATION.md` for recorded evidence.

The staff portal now ignores any old Chinese-language preference and uses Burmese only. Its
viewport layout keeps round controls and the result picker visible without document scrolling
at 1440x900, 1280x720, 390x844, 360x640, 320x568 and 844x390. History, settings and evidence
use native dialogs in the same page. The evidence upload action stays in a fixed dialog footer.
Very short (<330px) viewports fall back to scrolling to keep controls accessible.
`node testing/live-staff-layout.cjs` checks all five round states for clipping and overlapping
buttons, as well as the history/settings dialogs.

## Direct camera evidence

The evidence dialog now defaults to Camera -> Record -> Stop/review -> Send, without choosing
an existing file. Only video permission is requested; the microphone is not captured. The user
must explicitly start recording and explicitly send the reviewed clip. Camera tracks and timers
stop on dialog close, round changes, device termination, errors and component unmount. Generation
checks discard stale permission/recorder callbacks. Retaking clears the previous take on start.
The recorder bounds duration to five minutes and stops near 18 MB to reserve the final chunk
within the 20 MB input limit. Unsupported/denied cameras retain the explicit file fallback.

Browsers can produce WebM or fragmented MP4 with no final duration header. The separate scoped
`POST /api/live-staff/replay-recording/:id` accepts only bounded MP4/WebM buffers after the same
cookie/role/CSRF checks; it verifies the current waiting round before conversion and the existing
transaction checks it again before publication. `ffmpeg-static@5.3.0` is pinned in the backend
lockfile (bundled Linux binary 7.0.2). Conversion allows only local file protocols/forced container
demuxers, disables external MOV data references, uses one worker/thread, bounds allocation and
runtime, removes audio/metadata and produces baseline H.264 MP4. Existing MP4/header/duration
validation then applies. Temporary files are removed in all paths, and one conversion runs at
a time. The old MP4 staff/Telegram upload routes remain unchanged. This is still test-only.

The Docker build downloads the pinned static binary, executes a build smoke check, and ships it
with the backend. Static binary execution was also verified inside the local MySQL 8.4 runtime
image. No additional hosting service or external video-processing provider is used.

`api/testing/camera-recording.test.js` covers real WebM/fragmented MP4 conversion and rejection/
concurrency/cleanup. `testing/live-staff-camera.cjs` uses Chromium's fake device (never a physical
camera) and real MediaRecorder, then actual local conversion/publication/player decoding and
server-timed next round. It also checks denial, retake, close/discard/track cleanup, CSRF/stale ID
and 320x568 record/stop/send visibility.

## Staff visual refresh and feedback

The staff entry now uses a light slate/white palette with navy header and blue primary actions;
operator controls are grouped directly below the current action, without a stretched empty card.
The muted Live monitor uses the full panel width on normal mobile states and a wider desktop
column. Short-screen result selection uses a larger side-by-side monitor while preserving all
critical controls in the viewport. The public player styling is untouched.

Success feedback appears inside an open dialog, or in the connection row when no dialog is
open. It expires after 2.5 seconds and identical messages within 3 seconds are suppressed. Ordinary error feedback
expires after 7 seconds and appears inside the active dialog when applicable. An uncertain action
keeps its warning and state-recheck button until dismissed or canonical state confirms the action;
a recheck never resubmits the mutation. Effect cleanup
cancels old dismissal timers. `testing/live-staff-feedback.cjs` mocks all mutations and checks
auto dismissal, polling, duplicate suppression, round/control bounds and visible dialog errors.

## Medium monitor, mobile reachability and reminder cadence

The Live frame is now capped at 560px on desktop and 80%/300px in normal mobile states, with a
compact result-mode preview. Mobile uses natural min-height flow rather than clipping content at
a fixed viewport height. Forty state/standard-size cases fit without document scrolling; ten
very short-view cases retain reachable actions through scrolling.

Only `notify.wav` (a short, non-verbal chime) is used. Enabling silently primes the same Audio
element during the user gesture; it does not announce opening. Ten-second intervals are measured
from `closed_at` only before drawing. Twenty-second intervals are measured from `draw_started_at`
only while results remain pending. Server-time offset avoids device-clock drift. Interval keys
deduplicate polling/clock updates; only the latest overdue interval rings after reconnect.
Muted/disconnected/paused/settled/cancelled states do not ring overdue reminders. Locally accepted
result/cancel actions stop their reminders immediately, even before a subsequent poll.
`testing/round-reminders.test.mjs` verifies boundaries/state suppression;
`testing/live-staff-reminders.cjs` verifies actual audible WAV counts and silent opening with
controlled server timestamps and no backend mutations. Keep the dashboard open and enable the
reminder sound; browser/OS background and mute restrictions still apply.

## Automatic Live stopping (2026-11-15)

A trusted Live Staff iframe reporting ended or playing recorded footage now sends an
authenticated, CSRF-protected observation. Two reports from the same continuous
observation at least three seconds apart pause the stored public stream and broadcast
the pause to guest/member browsers. Reports are tied to the current URL and generation;
stale reports cannot pause a replacement stream. Multiple staff sessions do not overwrite
each other’s confirmation. The pause survives a round restart. Explicit staff resume
or a new link clears the automatic-pause marker.

The shared public player also independently removes its iframe after confirmed ended
or repeated non-live metadata, even without the staff dashboard open. A temporary
non-live report that recovers during confirmation is discarded. Buffering, ordinary
pause, unknown metadata, player errors and network silence do not trigger a global pause.
Iframe messages require the exact source window and trusted YouTube origin. Anonymous
viewers cannot globally stop the stream.

This uses iframe telemetry; it is not an independent, always-running YouTube server
monitor. If YouTube sends no usable metadata, automatic live classification is unavailable
and the staff warning remains. The external API/key and testing integration guards remain
disabled. Tests use controlled local iframe documents, not real YouTube traffic.

### Staff warnings replace the video area

All Live health warnings now appear inside the monitor's video box. A persisted public
pause also unmounts the staff iframe, including after staff-page reload. The video refresh
button is disabled while paused so it cannot restart a known ended/recorded feed. Explicit
resume in Live settings or a new live link uses the existing stream generation/reset path.
Transient buffering/unknown/player-pause warnings cover the monitor but do not globally
pause a healthy feed. Normal and compact result-selection layouts retain contained warnings.


## Live staff readiness and recovery

- Static startup feedback remains usable if the entry module cannot load. Session restoration
  retains the authenticated state during outages and offers an explicit retry.
- State reads have an eight-second deadline, share an in-flight poll and reject stale responses.
  Mutations invalidate pre-action reads; fresh canonical state is required before controls unlock.
  Logout verifies server revocation instead of treating a failed request as a completed logout.
- Confirmation buttons name the action. Acknowledgements include round context and distinguish
  private queued results from publication. Uncertain mutations are never automatically replayed.
- Portrait and expanded monitor modes retain the same always-muted iframe. Expansion restores
  focus on exit, traps keyboard focus and makes background controls inert. Mobile targets are 44px.
- History supports round/type/Myanmar-date filters, bounded keyset pages and separate Live/video
  audit categories. It reports read errors separately from an empty list. Initial event cursors
  come from the returned rows so an event arriving between queries is not skipped.
- File fallback checks MP4 size, duration and decodability before enabling Send. Backend codec,
  content, permission and current-round validation remain authoritative.
- `node --test testing/live-staff-tools.test.mjs` covers file/history/action contracts.
  `TMPDIR=/dev/shm node testing/live-staff-final.cjs` verifies compiled assets with every
  API, session and YouTube request mocked; no account credentials or production writes are used.
  `api/testing/live-staff-readiness.test.js` exercises event concurrency and history against only
  the guarded disposable database and is included in the normal API suite.


## Link-entry workflow

The settings dialog separates the last confirmed saved link/status from the editable draft.
Drafts survive local monitor refresh, pause/resume and remote revisions; a newer authoritative
revision can also replace an acknowledged state even if its URL matches an older snapshot.
“သိမ်းပြီး ဖွင့်မည်” submits URL and resume together in one existing transaction. Save-only retains
the current status. Both manual entry and Clipboard use the same trusted URL/video-ID parser.
Invalid entries are reported beside the field before any API call.

Clipboard reads expire after eight seconds. Closing settings, editing, reverting or submitting
an action invalidates the read, and its late completion cannot alter the draft. Feedback and
operation progress stay inside the active dialog. Same-video comparisons use canonical IDs;
the Live Staff API also skips unchanged settings under its transaction locks, without rotating
the player generation or rebroadcasting. Other internal stream-control callers retain their
existing explicit-refresh behavior.

`npm run test:live-staff-settings` tests the compiled interface with all session/API/YouTube and
Clipboard operations isolated: draft retention, atomic start, deadline/cancellation races,
validation, unchanged players, visible progress, ambiguous responses and responsive layouts.
The API readiness test also verifies no-op saves and real atomic saves in the disposable DB.
