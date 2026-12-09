# Foreground Live recheck — 9 December 2026

The reported device was Android Chrome, with about three seconds of loading after returning from another app. A three-second YouTube media refill is not evidence that the iframe was replaced. This release addresses verified app behavior; it cannot guarantee that Android or YouTube will keep decoding in the background.

## Confirmed regressions

- The warm-resume notice still had a full-area, 85%-opaque black background.
- A responsive player which needed over six seconds to resume media was replaced before its original document could finish recovering. The pre-change compiled browser reproduction failed the original-iframe assertion.
- The foreground handler sent `playVideo` even when current playback telemetry already proved the retained player was healthy.
- Real public YouTube widget metadata showed `alreadyInitialized` in response to repeated `listening`. Old fixtures instead emitted a complete initial snapshot each time. An acknowledgement proves bridge liveness, not current media playback.

## Behavior

Media wake-up runs in the visible return event, before queued data reconciliation. Fresh healthy playback receives a mute/probe without a redundant start. Frame recency also uses wall time, so a monotonic clock stopped during device sleep cannot make an old cached frame look current. Stale or buffering playback receives a muted in-place resume and a catch-up seek only when fresh Live/timeline evidence authorizes it.

Warm recovery keeps the iframe and shows a small, non-blocking status over the retained video. Cold starts and recorded/ended verification retain their opaque covers. Replays, results, server pause and day-end guards still own their presentation.

A silent widget receives the short six-second recovery deadline. A widget still acknowledging or reporting playback gets up to thirty seconds to recover media in place. An acknowledgement never clears the freshness check. Only one timer owns document replacement; a stuck player still reaches bounded automatic recovery and Retry. Hidden/offline time does not spend the visible recovery budget.

## Verification scope

`testing/live-foreground-recovery.cjs` tests the compiled app in Android Chrome emulation in Myanmar/Chinese, guest/member combinations. API, WebSocket and YouTube media are isolated fixtures. It covers healthy returns without redundant starts, device sleep with a stopped monotonic clock, a three-second refill, delayed acknowledgement-only recovery, actual Chrome page freeze/resume, stale-frame gating, non-Live covers, silent/stuck fallback, document identity and muted audio. It runs in the player CI coordinator.

A separate read-only public YouTube widget probe confirmed the real acknowledgement format. That probe verified protocol metadata, not decoded Live video. Physical Android Chrome and camera-to-viewer latency were not measured in this environment.
