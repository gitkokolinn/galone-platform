# Customer service and staff workflow release — 2026-12-08

User authorized all previously discussed changes, including linked-account navigation and removing mandatory handwritten staff notes. Complete each phase with focused checks before proceeding; run combined regression checks after all phases. Preserve financial permissions, locks, versions, idempotency, private audit records, and Burmese/Chinese user copy.

## Phases

- [x] 1. Persistent saved messages with categories, favorites, bilingual copy, search, create/edit/delete; insert before sending. Forwarding with recipient preview follows in phase 2.
- [x] 2. Staff message actions: reply quotes on both sides, copy original/translation, save, edit own sent messages, delete with retained private audit, multi-select, phone context menu and swipe reply. Versioned changes and retry-safe operations. Saved-media support follows in phase 5.
- [x] 3. Chat profile: simple Block/Unblock, personal Mute/Unmute, pin/follow-up/optional notes; reuse blocked list and add muted/managed lists; sync across phones and preserve appeals.
- [x] 4. Reading/navigation: search-to-message/context, overlay Back, per-chat reading anchors, unread boundary/count, pending message bubble, grouped bubbles, compact header, safe clickable links, typing indicators.
- [x] 5. Media: multi-image selection/preview/order/captions, existing validated uploads and retry identity; profile media/files/links, viewer previous/next/zoom/download.
- [x] 6. Linked accounts in warnings: permission-scoped profile navigation, identity/evidence/date, preserve filters and scroll; shared Wi-Fi is association rather than proof.
- [x] 7. Staff actions: replace mandatory handwritten notes with preset reasons or action-derived audit across finance, support and owner surfaces. Keep receipt/amount/bank-state confirmations, permissions and version guards. Manual notes remain optional.
- [ ] 8. Combined API, browser/mobile, build and cross-role regression; review diff, publish via repository checks and verify deployed artifacts if deployment remains authorized by repository workflow.

## Already present — extend rather than duplicate

Blocked inbox filter, message search, drafts, file validation/progress/cancel, translation/original toggle, downloads, sent/read receipts, reliable request reconciliation, and automatic staff claim on first send.

## Validation record

Baseline main: 8407a514ee90ae0ab50eebe18cd529dd7348b5b2. Prior read-only audit: `/workspace/audits/support-telegram-audit-20261208` (seven existing checks passed; search jump/back, old reading anchor and pending-bubble gaps reproduced). No production customer/account/financial mutation for tests.

Phase 1: support build passed; real isolated API test passed (staff isolation, concurrent retry, stale versions, deletion, private audit); 390px browser checks passed (create/search/favorite/persist/edit/delete). Default replies are bilingual and do not automatically send or modify payment/account state.

Phase 2: real isolated message API test passed (reply isolation, simultaneous edit retries, stale edit conflict, own-message permission, original-send replay after edit, cross-chat forward, delete and sanitized quotes, search exclusion, private audit, scoped context). Staff/user builds passed; 390px real local browser reply/edit/forward/delete checks passed. Message versions prevent late responses restoring old text. Pending forwards retain stable request IDs and reconcile before retry.

Phase 3: real isolated API checks passed for same-account/two-phone preference replay and stale versions, muted unread preservation, compact managed filters, simple permanent Block/Unblock, unchanged financial/auth state and blocked-user financial appeals. 390px browser profile/mute/pin/follow-up/block/unblock/managed-list checks passed. Image inspection identified and fixed the browser dialog default max-width leaving a strip on phones.

Phase 4: staff/user builds passed; 11 real-local 390px browser scenarios passed including old search result/context/gaps, reading-anchor return, nested Browser Back, pending bubble and live typing. Five timeline/link/typing/outbox unit tests passed. A new mocked cursor test reproduced the concurrency hazard and now passes: accepting an outgoing reply must not advance the server history cursor past an unseen earlier incoming message. Three real API suites (workspace/actions/preferences) passed together, including typing without message creation and deleted-message unread counts.

## Final review record

Phase 5: saved-media API test passed (private independent copies, original deletion, customer download restriction, caption editing, forwarding retries, direct private upload, archive filtering). Seven timeline/outbox unit tests passed, including reload recovery and stopping future photos without abandoning an uncertain current send. Sixteen real-local 390px browser scenarios passed, including partial upload failure + reload + reselect/resume with exactly three unique photos, gallery zoom/next/download/back, saved-picture insertion/editable caption, direct Saved upload and profile archive tabs. Visual review fixed odd-photo album layout and phone dialog width. File matching now shows a checking state and disables premature retry.

Final review: Saved recent-use ordering and composer slash suggestions are implemented. Profile refreshes its financial/access snapshot and discards superseded loads. Multi-save uses an attempt-specific retry ID; private panel state is actor-gated. Reset classification includes the new chat tables and preserves independent staff saved replies/media, including the underlying files. Required CI runs the new API, timeline, related-account browser and real customer-service browser suites.

Phase 6: related accounts now have named, explicit view buttons in finance and owner shared alerts, request warnings, player warnings and risk-review dialogs. Read-only previews reuse the existing profile/history components while keeping the original warning, filters, expanded evidence and scroll mounted. Missing/guest/invalid identifiers cannot become profile links; shared Wi-Fi remains an association. Backend API checks passed for named previews, pagination, finance/owner permissions, unchanged wallet/access/risk state and unchanged evidence fingerprint. Desktop (1440) and phone (390) browser checks passed with zero writes; nested scroll locks use a shared counter.

Phase 7: optional-note and preset-selection changes passed focused support/moderation/risk/account/payment API checks. Owner ban/release, registration decisions, campaign preview/cancel and receipt correction passed 16 API checks with empty/omitted notes. Owner and shared finance builds passed. Browser finance release reconciles its original operation without handwritten text or duplicated actions. Financial amount, receipt, owner-only controls, work-holder locks, bank-state decisions, evidence fingerprints and version guards remain in place.

Combined local verification: all 287 disposable API checks, all 280 contract/unit checks, ten reset boundary checks, all five builds and 17 real-API customer-service browser scenarios passed. Additional mocked browser checks cover eight support readiness scenarios, note-free moderation for staff/member/guest, finance release retry, related-account navigation and owner campaign cancellation. Browser viewport checks do not certify physical phone keyboards or native touch gestures. Production customer/account/payment data was not used for test mutations.

Final asynchronous-profile review reproduced one additional issue: an initial delayed preference response replaced a note typed after the request began, and an unrelated Mute action ended note editing. A live editing ref now protects the draft; only a successful explicit note save ends note editing. The regression failed against the previous build, then all 18 real-API customer-service browser cases passed after the fix, including Mute/Unmute while the note remains unsaved. Support build passed.
