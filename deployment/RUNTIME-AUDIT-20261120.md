# Runtime edge-case audit — 20 November 2026

## Corrected issues

1. **Connection exhaustion during withdrawal checks.** Ordinary and commission
   withdrawal transactions held a database connection, then borrowed another to
   read payment hours. A saturated pool could leave all transactions waiting for
   a free connection. Payment-state reads now accept and reuse the transaction
   connection. An actual MySQL pool with one occupied slot reproduces the previous
   failure and verifies that all checks now complete without another slot.
2. **Malformed history pagination caused HTTP 500.** Negative/fractional limits
   reached MySQL LIMIT parameters. History limits and admin page offsets now become
   bounded integers; non-finite inputs fall back safely. Valid public drawing
   history requests retain their 200-row maximum; other history remains bounded.
3. **Long filenames lost the extension.** Unicode names now truncate their stem
   while retaining the extension. A 200-emoji PNG name remains a valid 180-character
   PNG filename and can be encoded safely in download headers.
4. **Failed file writes could leave partial bytes.** Failed new writes remove
   their partial file, while an exclusive-create collision preserves the existing
   file. Fault injection verifies ENOSPC cleanup and EEXIST preservation. Uncertain
   database commits retain the existing conservative keep-file policy.
5. **Broken image previews lacked recovery.** Player/support components now turn
   decoding failure into a visible retry state. The browser regression injects a
   broken image response, retries and verifies the recovered image decodes.
6. The localization npm command referenced a removed script. It now runs the
   current localization contract checks.

## Verification

- 81 isolated API/business checks pass, including the new pool-budget, malformed
  pagination and file-failure regressions.
- All five interfaces build; 13 static/notification/localization checks, 31 staff
  bot checks and seven deployment recovery checks pass.
- Local browser checks cover profile/chat/photo/document roundtrips, exact
  download contents, lost-acknowledgement retry, image retry, both languages and
  responsive widths. Five-portal browser readiness additionally checks owner
  subpages, finance dialogs, alert controls and staff recovery from simulated 503.
- Runtime npm audits for API/user/admin report zero known vulnerabilities at the
  time checked. This is the package advisory result, not proof of no future issues.

Financial mutation tests use the guarded local database only. Production
verification is read-only or mocks browser write requests. Commission/VIP/reward
rates, historical balances and payment-service windows are unchanged. This audit
covers the exercised flows and reproduced failures; it cannot establish that every
possible future browser, network or operational failure is impossible.
