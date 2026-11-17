# Live table display

Open **https://galonegalonebet.com/live-board/** on the tablet, or choose
**ခုံပေါ်တင်ပြရန်** in the Live Staff footer. Tap **မျက်နှာပြင်အပြည့်** to enter
full screen. Touching the screen reveals the controls again.

The page is public and read-only. It exposes the current round's existing ID and
phase and the server time. It cannot start, close, settle or change a round and
does not expose players, stakes, balances or staff information.

The clock uses Myanmar time (UTC+06:30), anchored to server time and a monotonic
clock rather than the tablet's date or time zone. Date and weekday names remain
Burmese even on browsers without Burmese locale data. Round updates arrive through
the public guest socket and a 2.5-second refresh. After ten seconds without a fresh
response, the round number is hidden and the lost connection is indicated; it
returns after a successful refresh. Returning from sleep requests fresh state.

Screen Wake Lock is requested where the browser supports it. The operating system
can still release it. If the page indicates that automatic screen wake is
unavailable, adjust the tablet's screen timeout in its device settings. Full screen
requires a tap and may be unavailable in some embedded browsers; use the tablet's
normal Chrome or Safari browser.

Checks: `node --test api/testing/live-board.test.js`, the isolated API suite, and
`node testing/live-board.cjs` after `npm --prefix admin run build:live-staff`.
