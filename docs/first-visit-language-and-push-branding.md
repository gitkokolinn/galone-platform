# First-visit language and notification branding

The first visit with no saved Myanmar/Chinese preference shows a bilingual
language screen before the application providers or router mount. Either
button saves the existing `language` preference. Anonymous first visitors then
reach Preview before any signup/login dialog, including when they opened an
agent, direct-auth, protected-page or unknown link. Referral queries and fragments
remain on Preview, and safe protected destinations are kept for subsequent login.
The referral also survives client navigation in memory when storage is blocked.
Existing preferences keep normal deep-link behavior. A saved authenticated
session retains its requested route after language selection. Blocked preference
storage retains the choice in memory for that visit. Normal account and permission flows begin
after language selection; no automatic permission request is added.

The application shell is a lazy module behind the language screen. Document
language/title synchronization remains available during loading and recovery.
The existing recovery boundaries handle failed application downloads.

All user notifications use a versioned 192px full-colour PNG and a separate
96px transparent monochrome gong badge. Android masks the small status icon;
it cannot show the full-colour logo in that slot. The full-colour icon remains
available in notification layouts that support it. Customer service staff use
the same assets within their own worker scope.

The PNG logo preserves every decoded pixel of the existing 192px brand asset.
The badge comes from `shared/notification-badge.svg`. Reproduce the committed
assets with `node scripts/build-notification-assets.cjs`; no generated design
image is fetched at runtime. The staff notification icon is below 100 KB,
replacing its former 1 MB image.

Queueing, daily-opening broadcasts and delivery normalize branding. Previously
queued payloads therefore receive the corrected files too. Both workers also
use fixed branding, so a cached opaque favicon in a payload cannot restore the
white-square badge. Existing notification text, recipient isolation, tags,
links, read behavior and delivery deadlines are retained. Notifications already
displayed by the operating system are not rewritten.

Validation covers the PNG's real colour/alpha pixels, all user push families,
legacy queued payloads, both worker scopes and languages, first/returning
visitors, direct auth/referral links, blocked preference storage and eight
viewport sizes. Push transports and all browser account/payment APIs are mocked
in these checks; production customers do not receive test messages.
