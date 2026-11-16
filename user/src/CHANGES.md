# Frontend rebuild notes (design, JSX, CSS, locales and backend calls unchanged)

- hooks/useGame.ts: one shared GameProvider (was one full instance + WebSocket per useGame() call);
  infinite reconnect with backoff, 10s connect timeout, 90s silence watchdog,
  resume handler (visibilitychange / pageshow / online), re-sync after reconnect,
  duplicate checkAuth calls removed, loader only on the very first load.
- components/commoner.tsx: removed the unused 1-second fake simulation that re-rendered the whole app;
  Suspense around <Outlet/>.
- components/streamer.tsx / fullScreen.tsx: no /api/time polling while hidden; stream nudged with
  playVideo on resume; RELOAD_STREAM_AFTER_RESULTS toggle (default true = original behaviour).
- main.tsx: route-level code splitting (lazy), GameProvider at the root.
- All <img> tags: loading="lazy" decoding="async". Debug console.log calls removed.
- Deleted unused: components/testing.js, locales/*_org.json.

# Rebrand + mobile motion pass
- Brand: "老岛666" -> "老岛" (gold "666" suffix removed in loginCard, loginWithTg, headerPreview, locales/ch.json brand_suffix, register alt text).
  Telegram handles (laodao666_bot, laodaoCS) are real account names and were NOT changed.
- index.css: removed background-attachment:fixed, pattern layer promoted to its own compositor layer, transition-all limited to
  colour/opacity/transform/shadow, backdrop-blur disabled on touch devices (denser tint instead), touch-action: manipulation,
  overscroll containment, reduced-motion support, shared --ease-out easing, .route-fade page fade.
- streamer / streamerPreview / fullScreen: shorter, eased fadeUp/scaleIn; winGlow + goldShimmer kept static on phones.
- header / headerPreview: menus animate opacity+transform only, no overshoot easing, shorter timings.
- commoner: route content fades in (opacity only).

# Scroll fix (My Bets / Drawing History on mobile)
- Removed nested scroll containers in tabs/myBets.tsx and tabs/statsAndHistory.tsx; lobby.tsx scroller is now the only one.
- statsAndHistory: section no longer h-full + overflow-hidden (it clipped the list so you could not reach the end).
- index.css: removed global overscroll-behavior:contain rule on .overflow-y-auto (it blocked scroll chaining).

# UX pass (mobile)
- index.css: phone text-size floor (tiny 5-10px labels raised to 10-11px under 640px), .hit-area (44px touch target without changing the look), .skeleton loader.
- Added hit-area to ~39 small buttons and aria-label (from title) to 19 icon buttons; lobby tabs 40px -> 44px.
- Header refresh button now does a soft data refresh (spins, no page reload); it was a no-op before. Preview header uses the app:soft-refresh event.
- components/skeleton.tsx: skeleton placeholders in My Bets and Drawing History; Drawing History no longer swaps the list for a spinner on every refresh.
- Drawing History: "Load more" (fetches 20 older rounds per tap); My Bets: shows 10 rounds, then "Load more".
- locales: added load_more (ch + my).

