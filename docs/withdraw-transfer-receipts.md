# Withdrawal transfer receipts

After transferring money in the payment provider's app, staff enter the last
five digits of its transaction number before confirming the payout. The input
is a string: `03127` must retain its leading zero. Myanmar, Chinese and fullwidth
digits are normalized; a full transaction number is rejected rather than
silently cut to its first or last five digits.

The same rule covers regular withdrawals and commission payouts, the finance
and owner dashboards, and the bot's internal completion endpoint. Rejection
does not require a transfer reference. Retired payout broadcast callbacks now
return 410 even when the legacy rollout flag is set, so they cannot bypass the
canonical completion service.

`transfer_reference_last5` is added as a nullable column to both request tables
by the existing idempotent finance schema migration. Existing records are not
assigned invented references. Previously stored full finance receipts remain
readable. Completion writes the reference, wallet movement, audit, inbox
notification and durable push jobs in one database transaction. Only socket
delivery and public activity updates happen afterward.

Suffixes can repeat on different transfers. Request locks and request-scoped
receipts prevent duplicate completion; suffix equality is not used as a global
duplicate-transfer test. The reference cannot be overwritten after completion.
Both user history and staff history/export show the saved suffix. Notifications
include the payment method and masked receiving-account hint.

This records the staff member's confirmation, not an automatic bank verification.
Reconcile the suffix with the provider receipt, amount, account and time.
