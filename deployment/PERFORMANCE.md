# First-load delivery

Cold mobile measurements against production on 17 November 2026 identified a
roughly 704 kB uncompressed entry script and 133 kB stylesheet. The 1,026 kB
full-resolution logo also served as a favicon with an incorrect SVG MIME hint.
The guest view loaded its parent and child route chunks in sequence. With Chrome
limited to 1.6 Mbps and 150 ms additional latency, the guest layout appeared at
16.5 seconds; this is a controlled diagnostic, not a guarantee for every network.

The release addresses those causes:

- Public preview code is available together. A guest is routed directly to it;
  protected lobby/layout code loads when needed. Saved sessions warm protected
  chunks in parallel, while the existing server session validation remains in
  charge. Token expiry/revocation behavior is unchanged.
- Header/auth logos use 256-pixel, lossless WebP versions of the same artwork.
  A 48-pixel PNG favicon replaces the full-resolution logo request. Original
  artwork remains available. Reproduce with ImageMagick resize plus
  `-define webp:lossless=true`; this changes delivery resolution, not the UI layout.
- Selected-animal pictures are warmed on pointer/focus intent, instead of fetching
  all six alternate pictures as soon as the betting panel mounts. Visible normal
  images retain the browser's existing lazy-loading behavior.
- `scripts/precompress.mjs` produces Brotli (quality 6) and gzip (level 9) siblings
  during the root build and Docker build. No response compression runs on a live
  request. The gateway honors supported encodings and q-values, provides `Vary`,
  correct encoded lengths and HEAD semantics, and falls back to the original if
  a compressed sibling is absent or older than its source.
- Content-hashed JS/CSS can be cached for a year with `immutable`. Entry HTML and
  every proxied API response remain `no-store`; session headers and cookies still
  pass through. User-specific responses never enter the static asset cache.

`node --test testing/static-serving.test.mjs` starts a private disposable gateway
and API stub, checking bytes, negotiation, cache isolation, stale-file handling and
protected routes. It is part of CI before builds. `testing/public-preview.cjs`
checks local seeded login/navigation/socket behavior; never run its default demo
credentials against production. Its network check permits the explicitly
configured YouTube document embed and keeps application/API requests same-origin.

For release validation, repeat cold normal/throttled browser measurements on the
actual HTTPS host, check the shipped encodings, retained sessions and both guest
and signed-in routes. Browser measurements depend on connection latency, device
speed, live-video state, and whether transfers have completed at the sample time.

## November 28 first-visit follow-up

- Public `/` and `/preview` visits preload their actual built home/shared chunks
  and stylesheet in parallel with the entry. The build derives hashed filenames;
  direct account pages and saved sessions do not receive these public hints.
  Account forms load on demand, and the unused empty Redux provider is no longer
  part of the entry. Server session validation and persistent Live ownership stay
  in place.
- The initial HTML shows a localized loading card before JavaScript arrives.
  Offline, failed-module and 12-second slow-connection states still expose the
  recovery controls; successful startup removes the card without a reload.
- Visible animal tiles use 128px artwork on smaller screens and retain the larger
  version for wider/high-density screens. Header logo sizes match their actual
  CSS dimensions. Selected artwork uses 256px WebP exports of the original PNGs,
  reducing each file from 325–356 kB to 21–25 kB without changing its design.
  Generate normal small files with ImageMagick `-resize 128x -strip -quality 90`
  and selected files with `-resize 256x256 -strip -quality 90`.
- Critical header/tile images keep their allocated space while loading. A failed
  download gets at most two automatic retries per connection, and reconnecting
  retries a failed picture without reloading the page. Successful images remain
  cached; changing artwork cancels the previous retry lifecycle.
  A background tab does not spend its retry budget, and returning to the app
  resumes a remaining retry without requiring a separate network-change event.

`testing/player-images.cjs`, included in the player regression runner, checks
MY/CH guest/member image failures, reconnect recovery, responsive logos, bounded
permanent failures, artwork changes, preload scope and all six compact files.
The network recovery suite also holds the entry download to check the early
loading card and the later actionable state.
