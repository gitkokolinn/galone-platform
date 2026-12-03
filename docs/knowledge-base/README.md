# Knowledge base — Phase 1

This is the approved first content batch for the AI customer-service assistant.
All articles are `status: published`; later corrections should bump `version` and
keep the effective date. Every article is expanded to **300+ lines** with a
detailed Q&A bank so the in-memory retrieval has enough question variants.

Run the content check from the repo root:

```powershell
node docs/knowledge-base/_meta/check-kb.mjs
```

It fails if any file is under 300 lines, has a missing/duplicate language pair,
or is not `status: published`.

## What is included

Fourteen articles, each written in Burmese (`my/`) and Chinese (`ch/`):

1. System status, payment hours and announcements
2. Deposit rules and steps
3. Deposit not credited
4. Withdrawal rules and status
5. Commission withdrawal
6. Betting rules and payout table
7. Round timing, cancellation and “an sao” refunds
8. Checking results, Live and replay
9. Balance, commission and withdrawal hold
10. Refund, cancellation and dispute policy
11. VIP levels, daily first-deposit bonus and cashback
12. Agent/referral program
13. Common troubleshooting
14. Terms, security and chat rules

Every article has 5–15 real user question variants in its own language. The
loader uses those variants for the in-memory search because the knowledge base
does not use a vector database.

## What is not included yet (next batches)

- A separate public announcements article (currently summarised in the system
  article).
- More FAQ variants collected from real support chats.
- More detailed login/Telegram/registration troubleshooting.
- Any future promotion-specific terms, after the owner confirms the campaign.

## Rules for this knowledge base

- No account-specific data, balances, request status, bet history or win/loss.
  Those are answered by scoped tools or handed to staff.
- Personal balance, commission balance and `withdraw_hold` are handled by a
  server-side read-only tool, not by these articles.
- Amounts, rates and hours that can change are marked in `dynamic_facts` and
  should be generated from the live system when possible. The values written in
  the body are review references, not a second source of truth.
- No promises of refunds, approval, unban or fixed processing times.
- Each article stays in one language; the same `id` exists in both `my/` and
  `ch/`.

## Review checklist

For each article, please check:

- [ ] Burmese wording and Chinese wording sound natural.
- [ ] Amounts (5,000 Ks, 90 seconds, 10 seconds, 3 minutes, 11:30–00:30,
      12:00–00:00) match the current live rules.
- [ ] Payout examples match the official payout table.
- [ ] VIP percentages and agent milestone amounts match the current program.
- [ ] The article does not promise personal/account actions.
- [ ] Question variants match how real users ask.
- [ ] `status` stays `published`; changes bump `version` and `effective_from`.

## File format

Each article starts with YAML front matter:

```yaml
---
id: deposit-rules
title: ...
category: payments
language: my
version: 1
status: draft
effective_from: 2026-12-04
owner: support
dynamic_facts: [min_deposit, payment_hours]
questions:
  - ...
---
```

`_meta/categories.yml` defines the categories, and `_meta/synonyms.yml` defines
Burmese/Chinese synonyms used to expand search queries.
