# Finance staff balance adjustment

Finance staff may open Players → View account → Account → Balance adjustment. Select Add or Deduct, enter a positive whole-kyat magnitude and choose an existing correction reason. The original and resulting balances remain visible beside the final action, including short phone viewports. There is one explicit submission, without a second confirmation popup.

`POST /api/finance-staff/users/:id/adjust-balance` uses the existing authenticated Finance session and CSRF protection. The owner Finance namespace has the same route. Other staff roles gain no Finance access. The payload binds `operation_id`, signed `amount`, `expected_balance` and `reason`.

The server reserves the operation, locks the user row and compares the observed balance before writing. The wallet, `admin_adjustment` transaction, bilingual user notification, actor audit and operation receipt commit together. Hold/commission balances, login state, wagering requirements and account restrictions are not changed. A stale or insufficient-balance rejection is stored too, so a retry cannot start applying later when the wallet changes again.

Frontend storage persists the exact request before dispatch and fails closed when storage cannot be verified. Reload, another tab or a lost response resumes the same operation via its receipt; changed payloads cannot reuse that operation ID. Two phones with separate IDs but the same observed balance cannot both apply their stale confirmation. A subsequent deliberate adjustment requires reviewing the latest balance and confirming a new operation.

Successful adjustments appear in Finance audit, the shared player history and its adjustment totals. Owner audit can inspect the Finance actor and before/after amounts. This is a ledger correction, not a deposit or bonus, and adds no turnover. No new database tables are required.

Validation covers authenticated/CSRF boundaries, whole-kyat input, add/deduct, duplicate concurrent requests, independent stale phone requests, lost responses, durable rejections, rollback on ledger failure, bilingual notices, audit/history and preserved restrictions. Compiled browser fixtures cover phone/desktop layouts, a keyboard-height viewport, immutable retries across reload, explicit stale-balance refresh, storage failure and permission-gated entry. All wallet actions in those browser fixtures are mocked; database tests use only the guarded local testing database.
