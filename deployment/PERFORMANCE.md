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
