# Finance staff usability review

This change follows the 18-item finance staff design audit. It keeps payment approval, receipt verification, session preservation, role limits and transaction idempotency in the existing finance system.

| Item | Result | Verification |
| --- | --- | --- |
| 1 | Deposit and withdrawal cancellation reasons are separate; staff must choose a reason and can preview both translations. The API rejects deposit-only reasons on withdrawals. | Typed-reason unit tests, config integration, browser 1 |
| 2 | A financial review restriction stays visible without another risk/hold flag. | Browser 2 |
| 3 | Confirmation buttons name and color their actual action. | Browser 3 |
| 4 | Amount mismatch and missing checks have Myanmar validation; browser-native English errors are bypassed while server checks remain. | Validation unit tests, browser 4 |
| 5 | Request identifiers, timestamps and field labels have larger, darker text. | Browser 5, viewport captures |
| 6 | Complete safe-integer amounts fit mobile summaries without abbreviation. | Browser 6, 320–1440px |
| 7 | Mobile CSV/daily summary move into list options; service state stays visible. | Browser 7 |
| 8 | Sender and recipient information have separate named groups. | Browser 8, exact clipboard value |
| 9 | A completed/cancelled request can open the next matching pending request; opening it makes no monetary POST. | Browser 9 |
| 10 | Account details read cleared/restricted funds from the shared server wallet projection; inspecting an account does not update its wallet. Support, review and login-blocking controls are separated. | Projection unit test, real API/database test, browser 10 |
| 11 | Active filters and CSV scope expose request type, status, method, date basis, search and player identity; CSV previews the matching count. | Filter unit tests, browser 11 |
| 12 | Submission/completion times are labeled; selected date basis controls list and CSV order. | Real API/database test, browser 12 |
| 13 | Uncertain actions prioritize checking the original result and preserve the operation ID on resend. | Browser 13, existing recovery checks |
| 14 | Audit records filter by staff, action, target type/ID, text and Myanmar date range; long details expand separately. | Real API/database test, browser 14 and 20 |
| 15 | Mobile logout moves into an account menu; connection state stays visible and common touch controls have 44px targets. | Browser 15 |
| 16 | Service controls explain manual versus automatic mode in Myanmar; deposit and withdrawal remain independent. | Browser 16, existing payment control checks |
| 17 | Account tabs expose selection and panel labels, with arrows/Home/End keyboard navigation. | Browser 17 |
| 18 | Password reveal preserves Unicode input, autocomplete and form submission behavior. | Browser 18 |

Browser case 19 repeats queue, request, confirmation, account and keyboard-height views at 320, 390, 768, 1024 and 1440px. These browser fixtures intercept every API and websocket operation; they never edit a production account or ledger. Actual server/database tests use the guarded local `galone_test` database.

## Commands

```sh
node --test testing/finance-workspace.test.mjs testing/finance-rejections.test.mjs testing/finance-wallet-view.test.mjs
npm --prefix admin run build:finance-staff-shared
TMPDIR=/dev/shm node testing/finance-design.cjs
```

Set `FINANCE_STEP=1` through `18` to run one reviewed item; `all` runs the whole suite including the final viewport and filtered-empty checks. `FINANCE_UI_OUT` selects the evidence directory. `FINANCE_UI_BASE` can select another local static test port. Hosted testing requires explicit opt-in and still intercepts all account/payment APIs.

For the complete API suite, use the repository CI environment, including `LIVE_RESULT_DELAY_SECONDS=0` for legacy immediate-settlement fixtures. Dedicated delayed-result cases set their own nonzero delay. This test setting does not change the production ten-second result margin.
