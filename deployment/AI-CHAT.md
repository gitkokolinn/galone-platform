# AI customer-service assistant

The customer-service page now starts with an AI assistant. If the AI cannot answer
or the question needs personal/account data, it hands the player to the existing
human support inbox with an internal handoff note.

## Configuration

Set these in the runtime environment (the owner manages secrets):

```text
AI_PROVIDER=deepseek
AI_MODEL=deepseek-chat
DEEPSEEK_API_KEY=...
```

Optional later:

```text
AI_PROVIDER=openai
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-4.1-mini

AI_PROVIDER=gemini
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.0-flash

AI_TIMEOUT_MS=15000
```

Only DeepSeek is active until its key is present. OpenAI/Gemini adapters exist but
report unconfigured without keys. If the active provider fails, the assistant
hands off to staff instead of inventing an answer.

## Local-only code key for developer testing

If you do not want to use environment variables or a `.env` file, copy:

```text
api/src/services/ai/localKeys.example.cjs
```

to:

```text
api/src/services/ai/localKeys.cjs
```

and put the test key in that copy:

```js
module.exports = {
  DEEPSEEK_API_KEY: 'sk-...'
}
```

`localKeys.cjs` is gitignored, so it does not appear in `git status` or commits.
Environment variables still take priority. This file is for local developer
testing only; production must use the runtime environment/secret store. Never
put a real key in `localKeys.example.cjs`, `providers.js`, tests, or docs.

## Knowledge base

- Source of truth: Markdown files under `docs/knowledge-base/` (`my/` and `ch/`).
- At API startup the files are parsed, chunked and indexed **in memory**.
- No vector database, no KB tables in MySQL.
- `preview/Dockerfile` copies the knowledge base into the runtime image.
- The API resolves the directory from `docs/knowledge-base`, `../docs/knowledge-base`
  or the module path; `AI_KB_DIR` can override it.

All articles are currently `status: published`. A correction should bump `version`
and `effective_from`. Restart the API to reload edited Markdown files.

## Data access

Allowed, server-side read-only tools:

- deposit/withdrawal availability, schedule and maintenance
- public announcements
- latest/recent public drawing results
- the authenticated user's own `balance`, `commission` balance and `withdraw_hold`

Never available to the AI:

- recharge/withdraw request status or history
- bets, bet history, win/loss
- other users
- account freeze/review details
- any action (approve, cancel, refund, ban, change balance)

The model never receives SQL or database credentials. Forbidden/personal questions
are detected before the model is called and are handed to staff.

## AI chat storage

AI chat is separate from human support messages:

- `ai_support_sessions` — owner, language, state, linked support conversation,
  handoff reason/summary/confidence
- `ai_support_messages` — the AI-phase transcript (`user`, `ai`, `system`)

On handoff, the API creates/reuses the normal `support_conversations` row and
stores the handoff note on the AI session. Staff see an **AI handoff card** in the
support thread with a collapsible transcript. The AI transcript is never inserted
into `support_messages`.

A session is reused for an open human conversation so the player does not fall
back into a new AI chat after handoff. Once the human conversation is resolved, a
new AI session can start.

## Local testing

```powershell
node --test api/testing/ai-knowledge.test.js api/testing/ai-intents.test.js api/testing/ai-providers.test.js
```

The admin support-staff and user app builds also verify the UI:

```powershell
npm --prefix admin run build:support-staff
npm --prefix user run typecheck
npm --prefix user run build
```

With no `DEEPSEEK_API_KEY`, the AI page still opens but general questions
hand off to staff. Balance/commission/hold questions still work because they use
the scoped read-only tool. This is the expected fail-closed behavior.
