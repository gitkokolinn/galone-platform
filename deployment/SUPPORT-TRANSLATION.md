# Customer service automatic translation

Incoming Chinese messages can be displayed in Burmese for staff. Burmese staff
replies can be displayed in Chinese for players and guests using Chinese. The
original message remains unchanged, with an expandable original below each
successful translation. Attachments themselves are not sent for translation.

## Connect the provider

Add these variables to the **private VPS application environment**, then recreate
the application with the normal checked deployment process:

```dotenv
SUPPORT_TRANSLATION_PROVIDER=openai
SUPPORT_TRANSLATION_API_KEY=<your private OpenAI API key>
SUPPORT_TRANSLATION_MODEL=gpt-4.1-mini
```

An existing server-side `OPENAI_API_KEY` can be used instead of
`SUPPORT_TRANSLATION_API_KEY`. The provider must still be explicitly enabled.
Never place the key in a `VITE_` variable, a source file, browser storage or chat.
Use an API project with an appropriate usage budget. ChatGPT subscription access
alone does not provide API billing or an API key.

Without a configured provider the dashboard reports that translation is not
connected. Messages and attachments continue to work normally. Setting
`SUPPORT_TRANSLATION_PROVIDER=off` disables automatic translation.

## Delivery and verification

- Messages are saved and acknowledged before translation is requested. A provider
  failure cannot roll back, block or duplicate the original chat message.
- Authenticated member, guest and staff routes authorize the conversation before
  retrieving a message. Only incoming messages can be translated.
- Only the quoted message text is submitted to the official OpenAI API. Files,
  account/session tokens, user profiles and wallet records are not submitted.
- Numeric values, phone numbers, URLs, email addresses and references are masked
  before submission. Missing, duplicated or invented numeric values cause the
  translation to be rejected, leaving the original visible.
- Original/translated text is rendered as text. A message cannot supply tools,
  HTML or instructions for executing application operations.
- Successful translations are stored by message, target language and source hash.
  Concurrent readers share one in-process provider call; later views use the
  database cache. Failed calls back off before another attempt.
- The provider request has an 8-second deadline. Browser work is limited to two
  active requests and abandoned queued work is cancelled on conversation changes.

Before enabling this against customer messages, verify with synthetic Chinese
and Burmese support messages containing an amount, phone and reference. Confirm
both roles see the translation, the original remains available and a temporary
provider failure keeps the conversation usable. Automated tests use a disposable
database and a simulated provider; they do not spend API credits or read live chats.

## Account access controls

Finance staff can reopen a login freeze only when the server recorded its origin
as Finance. A reason and the current freeze version are required. Owner-origin
or legacy freezes without a known origin require the main administrator. Opening
login access does not release a separate financial review restriction, change a
balance or restore revoked sessions. The player signs in again after reopening.
