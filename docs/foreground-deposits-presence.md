# Foreground Live, deposit review and player presence

Implemented together after approval on 9 December 2026. These changes do not reset existing users, payments, settings or rounds.

## Live

Foreground events are coalesced. A retained YouTube player is muted, resumed and checked in place. Time away alone never rebuilds the iframe; unresolved playback receives bounded player-only recovery. Drawing/replay/result guards remain authoritative. OS-discarded documents and expired players can still require a new load. Browser simulation cannot prove delay or loading behavior on a physical iOS/Android phone or a real YouTube broadcast.

## Deposit review

A submitted last-five-digit suffix is not a unique bank transaction identity. Requests remain pending for bank verification; matching method/recipient/time-context records are advisory. Actual submission retries still reuse their original request receipt. Existing cancelled records are not modified.

The pending inspector groups sender, recipient, amount, suffix and request time. Normal approval uses one explicit bank confirmation; large amounts (500,000+) require amount entry and open risks still require acknowledgement. Cancellation and received/uncertain-money reviews have separate preset lists. Duplicate cancellation selects an existing completed deposit belonging to that same player. Protected received-money holds keep their owner resolution requirement.

Approval persists its operation receipt and wallet credit in one transaction. The browser keeps the same action ID across unknown responses/reload. A failed next-record read never authorizes another credit. An automatically opened next request still requires its own bank/risk confirmation.

## Presence and approximate location

Only explicit authenticated foreground signals count as current use. They are sent every 20 seconds while visible and immediately on visibility/lifecycle changes. An unresponsive foreground socket becomes stale after 55 seconds; pings and background sockets do not refresh activity. Multiple browser records aggregate without hiding another active tab. Last activity persists at most once per minute while active and on visibility/close transitions. Missing old activity remains unknown, distinct from account registration time.

Finance and main admin share the same compact presentation. Owner device details may include IP; finance responses do not. Browser-cookie records identify browser profiles, not verified physical hardware. Only coarse allowed in-app page names are sent.

Public-IP estimates use https://api.ipapi.is over HTTPS, asynchronously, with a persistent 30-day successful cache, 6-hour failure cache and durable daily call budget. Only IP is submitted; no player ID, messages, payment data or browser agent is sent. City/country are explicitly labelled estimates. A changed/missing IP lookup never falls back to the previous IP's city. First-connection estimates are snapshotted for newly observed browser records; absent historic estimates remain unknown. No location/IP similarity triggers account restrictions.

Anonymous operation needs no key or billing. The default local budget is 25 new IP lookups per UTC day (provider currently offers 30 anonymous requests/day). Optional server-only `IPAPI_IS_KEY` raises the local budget to 900/day, within the documented 1,000/day free-account quota. `GEOLOCATION=off` disables external lookups. Exhausted quota or provider errors show unknown location and never block account access or Live. No paid plan is selected or enabled.

Provider documentation checked 9 December 2026:
- https://ipapi.is/pricing.html — free tier includes commercial use; anonymous/free-account quotas differ.
- https://ipapi.is/developers.html — anonymous and authenticated response schemas.

Prelaunch reset inventory includes the added activity/location tables; the provider usage counter is retained so a reset cannot bypass its daily quota. No production reset is performed by this release.
