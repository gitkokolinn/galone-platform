# Reviewing a finance warning

Finance staff can review, dismiss or reopen ordinary warnings from the warning list, the player profile or request details. The shared confirmation shows the current evidence, relevant account/request/device facts, a mandatory private review note and the review history. Main-admin escalations and supervisor-required amount warnings can only be decided by the owner.

Each decision binds the displayed evidence fingerprint and review version. Changed evidence or another intervening decision returns a conflict rather than clearing unreviewed material. An identical retry records only one decision. The warning state, resolved marker, private note and audit history commit together; none of these actions change login, account bans, finance restrictions, payout authorization or balances.

Producers assign a unique material-evidence identity. Reobserving the same evidence, including a changed observation time or reordered related-account set, does not create another warning, admin event or Telegram alert, even after review. New related accounts, devices or transfer/request IDs create a new warning while retaining the old review. Structured facts and the evidence fingerprint remain available to authenticated reviewers. Legacy event identities and historical text remain readable.

The old unversioned Telegram review callbacks now direct staff to Dashboard so they cannot dismiss unseen changes. New Telegram alerts link to the owner's warning view. Player notifications are unaffected. The additive risk_review_history table and warning columns are included in normal database backups.
