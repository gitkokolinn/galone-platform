# User experience review — 2026-11-17

The Live surface now keeps its full area during connection, buffering and refresh. The old iframe is removed on refresh, and a new iframe remains hidden until trusted YouTube playback starts. The cover fills the same surface on phones, tablets, desktops and in fullscreen. Player fallback controls receive actual clicks. Live-only source validation and automatic stops remain in place.

My Account groups identity, current balances, today's activity, lifetime totals, referral details, pending requests and notification settings. Refresh failures preserve the visible account data. Copy actions have readable success/failure feedback and selectable fallback text. The push state is checked for the subscription belonging to this browser and user, rather than inferred from browser permission or a cached flag. Older status responses cannot overwrite an enable action.

Customer-service chat keeps drafts on errors and retries with the same message ID. Mobile Enter inserts a newline; desktop Enter sends, with IME composition and Shift+Enter respected. Date separators use Myanmar calendar days. The composer grows within the visible keyboard viewport, and delivery labels reflect actual sent/read state. Sending, retry, empty, offline and error copy is localized.

Action feedback uses the shared black/gold notice stack. Payment review and cancellation dialogs render outside scrolling containers, trap focus, support Escape before submission, and fit short viewports. Confirmation guards prevent duplicate requests. A previous copy timer cannot dismiss a newer submission receipt. Payment status refresh updates authoritative balances and surfaces partial refresh failures. Cancellation failures preserve the current list and provide a retry path.

Sign-in, registration, receipts/history, waiting phases and Live notices use icons matching their actions. Icon controls in the touched flows have explicit accessible labels and touch targets. Account and receipt text wraps for long Myanmar/Chinese values.

All 1,070 original Myanmar/Chinese dictionary pairs were reviewed. The current dictionaries contain 1,115 matching keys. Terminology, payer/recipient labels, request acknowledgements and next-action copy were revised; unsupported timing guarantees and obsolete navigation instructions were removed. Static checks find no missing translation keys or mismatched placeholders. Native language-menu labels deliberately remain in their own languages.

## Verification

- All five production interface builds and TypeScript checks.
- 65 isolated backend tests, including current-browser push status and recipient isolation.
- 7 notification delivery tests, 5 static delivery/cache tests and 7 deployment recovery tests.
- `testing/user-experience.cjs`: local-only fixtures for guest/member Live controls, four viewport sizes, refresh, fullscreen and live-only stops; account refresh/copy/push; chat retries and keyboard sizes; cancellation feedback; deposit/withdraw review, pending requests and balance synchronization; both languages.
- `testing/live-player.cjs` and `testing/live-player-integration.cjs`: trusted events, autoplay/manual play, error/retry, results transitions and paused/closed player cleanup.
- Notification navigation and guide regressions; hosted portals, retained sessions and read-only/mocked UI verification after deployment.

Financial/chat/push browser fixtures intercept their actions locally. They do not send actual payments, bets, messages or notifications to players. Existing authentication/session policy and server-owned financial rules remain authoritative.
