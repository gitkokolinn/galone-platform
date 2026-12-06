# Withdrawal transfer image receipts

Regular withdrawals and commission payouts require a private JPG, PNG or WebP receipt (maximum 5 MB). Outgoing payments no longer require the last five transaction digits. Historical digit references remain readable and are never invented or deleted.

The finance/owner workflow is claim → verify the exact amount and recipient → transfer in the provider app → report that the transfer has occurred → upload and preview the receipt → confirm completion. Reporting a transfer records its actor and request fingerprint without finalizing money. It survives navigation, upload errors and verification expiry. A reported transfer cannot be cancelled, refunded, released or reassigned by ordinary actions. The owner alone can take over responsibility with a current version, original-transfer confirmation and an audited reason; the original transfer actor is preserved and money is not sent again. Staff retry the receipt, never the bank transfer.

Every completion channel, including legacy owner and internal bot endpoints, requires the same request-bound stored image and current recipient/amount fingerprint. Finalization, wallet movement, audit and the private notification/push job commit together. Missing/corrupt evidence and inbox persistence errors leave money unfinalized. Retrying a stored image is idempotent by request and file hash; identical images across different requests do not authorize duplicate completion.

Staff can view evidence on the request. The owning player can view/save the current receipt from their withdrawal history or the scoped private notification after completion. Neither file URLs nor storage keys are published. Authentication and request ownership are enforced on each image request; files are served privately with no-store, nosniff and a sandbox policy. Browser previews are revoked on close, unmount or account change.

The owner can correct completed evidence only with a reason and the current evidence version. Previous files remain available in staff revision history and audit. A correction notifies the owning player without paying money again. A request retains at most ten image versions. Old generic owner payout actions lead to the canonical finance workflow.

The additive payout_transfer_states and payout_receipt_images tables retain metadata. Files live beneath .support-files/payout-receipts in the protected runtime volume, included in the existing encrypted runtime/offsite archive. An uncertain commit retains its file until database references can be checked.

Acceptance checks cover both payout wallets, no-image bypass rejection, file validation, upload replay, expiry after a reported transfer, cancellation/reassignment prevention, cross-player isolation, retained money after inbox failure, owner correction/version history, localized phone previews, retry and account switching. No production customer payment is used for testing.
