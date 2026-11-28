# Notification and page navigation

The user app opens notifications in a drawer using the `notice` search parameter. The pathname and mounted lobby remain unchanged, preserving the Live iframe, selected animals, amount and scroll position. Browser Back, Escape, the close button and the return button dismiss the drawer. Focus stays inside it and returns to the trigger when closed. A direct `/notifications` URL remains supported.

Home summaries are full buttons. Unread messages open the unread inbox; available rewards open pending bonuses. Opening the bonus list does not claim a reward. Claims retain their server validation and duplicate-submit guard. Registration and promotion rewards remain visible in the inbox instead of blocking the lobby with recurring dialogs. The frozen-account and browser push permission flows retain their existing behavior.

Opening a specific message expands its text and saves its read state. Opening the inbox alone does not mark all messages read. An expanded unread item remains visible after saving; a failed save retains the unread state and offers retry. Refresh failures preserve the previous list. Financial messages expose recent authoritative request records, grouped by request ID with their latest status; legacy message text is never parsed to guess a transaction ID.

Realtime IDs are deduplicated before changing counts. Transient notifications share one stack, have a close button and the incoming-message queue advances after six seconds. Push clicks focus an existing app window and ask its router to open the linked item; old windows fall back to navigation. Only approved paths on the same origin are allowed. Single-recipient and range announcements never broadcast to unrelated players. The item lookup enforces recipient ownership, including for older notifications outside the latest list.

Standalone protected and public preview pages have one consistent home link; login and registration return to the preview. The lobby and its betting, results, bets and wallet tabs do not show an extra home button because their tab bar already provides navigation. Page-local duplicates were removed from VIP, agent pages, the playing guide and replay pages. Trailing slashes do not change this rule. Brand artwork fills a borderless circular mark on the user header, preview, login and registration screens. The public title, description, WebSite name, Organization logo, canonical URL, Open Graph tags, robots file and sitemap use the primary domain. Search engines decide when to recrawl and which title or snippet to display.

Validation:

- `npm run build` builds all five interfaces.
- `npm test` runs isolated API tests, including recipient-only item lookup and persisted read state.
- `node --test testing/notification-delivery.test.mjs` checks push reuse, fallbacks, unsafe URLs and recipient isolation.
- `node --test testing/static-serving.test.mjs` checks compression, caching and authenticated API boundaries.
- `node testing/notification-navigation.cjs` checks browser navigation, preserved Live/draft/selection/scroll, read and refresh failures, one dummy claim, socket deduplication, Myanmar/Chinese, home links and SEO assets. It requires the disposable localhost API/database and a current preview gateway at `http://127.0.0.1:4192` (or `NOTIFICATION_UX_BASE`), and rejects nonlocal targets. It never submits bets or payments. `testing/notification-ux.cjs` is its retained alias.


Search branding follow-up (2026-11-18): the public HTML already exposes the requested Myanmar title and description to Googlebot. A matching WebPage node now complements the WebSite/Organization graph, and the sitemap records the genuine homepage update date. Google controls when it recrawls and may rewrite titles/snippets; updating app metadata does not immediately replace a cached Google result.

Search snippet follow-up (2026-11-28): the app root and the bootstrap recovery section use Google's `data-nosnippet` attribute so rendered balances, navigation and temporary error copy are excluded from search snippets. The approved description remains in the head metadata and structured data, outside these elements. Indexing remains enabled; the sitemap records this actual homepage markup update. After publication, an owner or full user of the verified Search Console property can inspect `https://galonegalone.com/` and request indexing. Recrawling and the final snippet remain Google's decision.
