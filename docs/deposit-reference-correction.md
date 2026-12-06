# Deposit transfer-number corrections

Finance staff and the main admin use the shared request inspector. Deposit cancellation now includes `wrong_transaction_number`, meaning that the last five digits of the completed bank transfer do not match. This reason is excluded from withdrawal and commission cancellation.

For this reason, the locked pending deposit, cancellation audit, bilingual inbox notification and push queue entries commit together. A notification insert or queue failure rolls the cancellation back. Retrying a cancelled request does not create another notification. No balance is credited or deducted.

The private notice stores a server-created context containing the cancelled request ID, reason code and `kpay` or `wave` method. Both the API and private socket return this context only to the recipient. The user interface derives an internal help link from the validated context; it never follows a URL from that context.

The notice links to `/recharge?help=transaction&method=kpay` or `method=wave`. This opens and scrolls to the correct bank's transfer-number guide. The guide explains how to find a completed transfer, copy its last five digits, preserve leading zeroes, and avoid another bank transfer if already paid. A separate button focuses the existing transaction-number field. It never submits a deposit. Pending-request and service-closed form restrictions still apply. Ordinary deposit visits keep help collapsed. The existing KPay reference image remains available; WavePay uses written steps because no WavePay guide image is shipped.

The nullable JSON column `notifications.notification_data` is added during the existing notification bootstrap. Existing notifications retain their text, read state and null context. Bootstrap is safe to repeat.

## Validation

- `node --test testing/finance-rejections.test.mjs testing/localization-contract.test.mjs testing/notification-delivery.test.mjs testing/push-locale.test.mjs testing/push-branding.test.mjs testing/ticker-intent.test.mjs`
- `node testing/deposit-correction-ui.cjs`: isolated MY/KPay and CH/WavePay browser flows at 390px and 320px, request-scoped history, visible guide, leading zeroes and no automatic deposit submission.
- `FINANCE_COMMISSION_STEP=10 node testing/finance-commission.cjs`: isolated staff cancellation selection, bilingual preview and one submitted reason.
- Required CI runs all five builds, the browser regressions above, and `api/testing/deposit-reference.test.js` against disposable MySQL. The database tests cover both staff roles and banks, recipient isolation, push context, retries, rollback and additive migration of old inbox rows.

All test users, subscriptions, payments and network transports are disposable fixtures. No production cancellation or live push is used for validation.
