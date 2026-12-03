# Authoring guide for the 300-line expansion

This guide is for expanding `docs/knowledge-base/my/` and
`docs/knowledge-base/ch/`. It is not loaded by the AI at runtime.

## Hard requirements

- Every article file must contain **at least 300 lines** (aim for 320–360).
  Count with `(Get-Content <file>).Count` or `wc -l`.
- Keep the existing YAML front matter keys. Set `version: 2`. Keep
  `status: published` and `effective_from: 2026-12-04`.
- Keep the same `id`, `category`, and `language`. Only the matching language
  folder may contain that language.
- Write the body in Burmese for `my/` and Simplified Chinese for `ch/`. Product
  names (KPay, WavePay, VIP, Live, YouTube, AI, withdraw_hold) may stay in Latin.
- Add at least **40 distinct Q&A entries** (aim for 50) plus detailed sections.
  Do not pad with blank lines, repeated questions, or repeated answers.
- Every Q&A must be relevant to the file's topic. Vary the phrasing like real
  users: short questions, full sentences, typos are not necessary, but include
  natural variants.
- Preserve all existing facts and do not invent new fees, limits, timelines,
  guarantees, promotions, or policies.
- Do not promise approval, refunds, unban, fixed processing time, or profit.
- Do not expose staff-only details or claim the AI can perform account actions.
- Use plain Markdown. Tables are allowed. Keep paragraphs readable.

## Approved facts (single source of truth)

### Hours

- Deposit/withdraw service: **11:30–00:30 Myanmar time (UTC+06:30), daily**.
- Game rounds: usually **12:00–00:00 Myanmar time**; staff can pause, restart,
  or extend. Say “usually”, not a guarantee.
- Support/AI is available in the app; staff replies depend on staff availability.

### Payments

- Methods: **KPay** and **WavePay**.
- Minimum deposit: **5,000 Ks**.
- Minimum withdrawal: **5,000 Ks**.
- Minimum commission withdrawal: **5,000 Ks**.
- Use the payment account shown inside the app. Do not use an account from a
  random message or screenshot.
- A **transaction ID** is required. The ID must be correct and unused.
- Only **one pending deposit** and **one pending withdrawal** at a time.
- Reusing a transaction ID can auto-cancel the duplicate request.
- Deposit review happens during service hours. Do not promise instant credit.
- Withdrawal requires cleared funds, completed turnover/wagering where
  applicable, no other pending withdrawal, and no account review/freeze.
- A pending withdrawal amount is held as `withdraw_hold`. It is not lost.
  Rejection releases the hold back to the balance.
- Commission is a separate balance and is withdrawn separately.
- Cancelled/duplicate deposit requests do not credit the balance. The original
  bank/payment transfer must be checked with the provider.

### Betting

- Six animals:
  - Burmese: ကျား (tiger), ဆင် (elephant), ငါး (fish), လိပ် (turtle),
    ကြက် (chicken), ပုဇွန် (shrimp).
  - Chinese: 虎、象、鱼、龟、鸡、虾.
- One-animal bet: 1 appearance = 2x, 2 appearances = 3x, 3 appearances = 4x.
  No appearance = no payout.
- Two-animal bet: both selected animals must appear; payout 6x.
- Three-animal bet: the system splits it into three pair bets; total stake is
  3x a single pair stake. Any one pair can pay 6x on that pair.
- Betting window: about **89–90 seconds**. Result display: about **10 seconds**.
- If the draw does not start within **180 seconds (3 minutes)** after betting
  closes, the round may be cancelled and stakes refunded.
- “An sao” / အံစောင်း / 安扫 (无效场) means a cancelled round; all stakes are
  refunded and there is no win/loss.
- Staff can cancel a round; refunds go back to balance, not to a bank account.
- Settled bets are final and are not refunded just because the player lost.

### Results / Live

- Public drawing results are visible in the app; AI can answer public results.
- AI must not answer the user's own bets, bet history, win/loss, or other users.
- Live is normally watched through YouTube Live; staff can pause/restart it.
- Some rounds have replay/evidence, including cancelled-round evidence.
- If a result is delayed, wait; a round can be voided after the 3-minute timeout.

### VIP / bonuses

- VIP is based on lifetime approved deposits and never decreases.
- Thresholds and rates:
  - VIP1: 0 Ks, daily first-deposit bonus 3%, loss cashback 2%
  - VIP2: 300,000 Ks, 5%, 3%
  - VIP3: 1,500,000 Ks, 6%, 5%
  - VIP4: 7,000,000 Ks, 8%, 7%
  - VIP5: 30,000,000 Ks, 10%, 10%
- Daily first-deposit bonus: first approved deposit of the Myanmar day, once per
  day, auto-credited at approval, based on the VIP level at that time.
- Loss cashback: calculated daily at **12:00 Myanmar time** for the previous
  Myanmar day, based on net real-money loss and current VIP rate. It is
  **claimed manually**, does not expire, and can be taken with “Claim All”.
  Promo/bonus credit received that day is excluded from the loss calculation.
- Turnover/wagering requirements may apply to bonuses and deposits. Do not
  invent a specific multiplier if it is not stated in the existing article.

### Agent / referral

- Qualification: total approved deposits of at least **10,000 Ks** and at least
  one settled bet.
- Direct referral commission: **2%** of the invited player's bet.
- Second-level referral commission: **1%**.
- Commission is calculated when a bet is placed; if the bet is cancelled and
  refunded, the related commission is reversed.
- Milestones:
  - 5 valid players: 10,000 Ks
  - 10 valid players: 10,000 Ks
  - 20, 30, …, 100 valid players: 20,000 Ks per step
  - After 100: every additional 10 valid players = 30,000 Ks
- Milestone rewards are claimed in the agent center.
- Commission is a separate balance; minimum commission withdrawal is 5,000 Ks.
- Multi-account/fake-player abuse can cancel commissions/rewards.

### Refunds / cancellation

- Refundable: an-sao/cancelled round, draw timeout, staff cancellation, rejected
  withdrawal hold, duplicate/cancelled deposit request (no credit).
- Not refundable: settled bets, completed deposits/withdrawals, voluntary losses,
  abuse-related cancellations.
- Refunds go to the in-app balance only.
- Disputes need user ID, drawing ID, bet type/stake, bet time, and screenshots or
  video if available. AI cannot decide a dispute; staff review.
- Do not promise a specific refund result or time.

### Policies / security / chat

- 18+ only. One account per person. No multi-account, fake identity, bonus abuse,
  or fraud.
- Suspicious activity can lead to temporary review/restriction.
- Never share password or OTP. Staff never ask for password or OTP.
- Do not share other players' data or payment evidence.
- Chat: no abuse, threats, discrimination, spam, or profanity. A profanity
  warning may block a message; repeated abuse can restrict the account.
- Responsible gaming: set time/money limits, take breaks, do not chase losses.
- Privacy: data used for account, payment, and support; changes announced.
- AI cannot see account freeze/review details or reverse them.

### Troubleshooting

- First: check network, refresh/reopen, re-login, update browser/app.
- Live: wait, check announcement for pause, try another browser/device.
- Results: wait for publication; check round status; 3-minute void rule.
- Chat: check network, send limit, refresh.
- Notifications: browser/device permission; iPhone Safari add to Home Screen;
  notifications are not guaranteed; check in-app notices.
- Account/payment/bet-specific problems go to staff.
- AI cannot fix account state, approve payments, or change results.

## AI scope reminders (use in articles where relevant)

AI can answer:

- system/payment availability, hours, maintenance, public announcements
- general rules/FAQs: payments, betting, results, VIP, bonuses, agent, refunds,
  policies, troubleshooting
- public drawing results
- the logged-in user's own balance, commission balance, withdraw_hold

AI cannot:

- see recharge/withdraw request status/history
- see bets, bet history, win/loss
- see other users
- see account freeze/review details
- approve, cancel, refund, unban, or change balance
- promise outcomes

When a question needs the above, the AI hands off to staff and creates an
internal handoff note.

## Suggested structure (adapt to the topic)

1. Short summary / “in one minute”
2. Key facts table or list
3. Detailed step-by-step
4. Examples / scenarios
5. Edge cases and common mistakes
6. What the AI can and cannot do (where relevant)
7. **Q&A bank** with 40–50 numbered questions and answers
8. Quick checklist
9. Related articles
10. Version/status footer (optional; do not remove front matter)

The Q&A bank can be the largest section. Each entry should be a heading plus a
short answer, separated by a blank line, so it naturally adds lines without
padding.
