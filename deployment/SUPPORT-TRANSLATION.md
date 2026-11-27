# Customer service automatic translation

Incoming Chinese messages can be displayed in Burmese for staff. Burmese staff
replies can be displayed in Chinese for players and guests using Chinese. The
original message remains unchanged, with an expandable original below each
successful translation. Attachments themselves are not sent for translation.

## Connect the provider

### Main administrator setup (recommended)

Open `/owner-testing/settings#support-translation` with a main **super administrator**
account. Paste a Gemini key into the password field and choose **စမ်းသပ်ပြီး ချိတ်ဆက်မည်**.
Both legacy standard keys and current `AQ.` authorization keys are accepted as
opaque, header-safe values. Copied surrounding whitespace/quotes are removed;
the credential itself is preserved. Browser and server share the same validation
and permit values up to 4,096 characters. Google performs actual authentication.
The server tests two synthetic messages in parallel, checks languages, a meal
question, a negative cancellation instruction and immutable amount/reference
values, then activates the setting only after both tests and
private storage succeed. Customer messages are not used for the connection test.
No VPS terminal or application restart is needed for this method.

An existing, uniquely identified Google key in the translation integration's own
environment fields can be tested without revealing it to the browser or entering
it again. The owner still explicitly connects it and both probes must succeed.
Joined setting lines from a console paste can be recognized only when the complete
Google key has unambiguous boundaries. Other providers' credentials, unrelated
environment variables and multiple conflicting Google keys are never selected.

The key bypasses Redux/query caches and browser storage. It is never returned by
the status API. A private AES-256-GCM encrypted record under
`TEST_DATA_ROOT/.support-translation/settings.enc.json` survives normal deployments;
the enclosing directory is mode 700 and the file mode 600. Encryption is derived
from `ADMIN_JWT_SECRET` with a separate context. If that secret changes or storage
cannot be read, dashboard-configured translation fails closed and the owner can
re-enter the key. Protect runtime secrets with the existing private/offsite backup
process. Do not copy this file into public web assets.

Dashboard settings take precedence over environment settings, including a saved
disabled state. Use **ဘာသာပြန် ပိတ်မည်** to disable immediately. Environment-only
configuration below remains supported when no dashboard record exists. Neither
mode changes Google billing plans or automatically selects a paid fallback.

Only a verified super-administrator Bearer session can connect or disable; cookies
alone cannot authorize a write. Status reads are also owner-only and `no-store`.
Concurrent retries share the same probe; operation receipts and revision checks
prevent a lost response from repeating a completed connection test or replacing a
newer setting. The encrypted record includes the administrator ID and timestamp.
Failed probes/storage leave the current working configuration unchanged. Ordinary
messages/files continue working independently.

Both chat history flags and translation requests read the same application-level
configuration. The optional dashboard record does not alter payment, player,
staff or wallet data. Synthetic/provider tests must still pass with the operator's
actual key before claiming that real provider access is available.

### Server environment setup (alternative)

Choose one provider in the **private VPS application environment**. The key and
provider remain server-side; neither is configured through the chat interface.

### Gemini

Create a dedicated API key in Google AI Studio. Add the following to
`/opt/galone/app.env` using an editor on the VPS; replace any existing translation
settings instead of adding duplicate entries:

```dotenv
SUPPORT_TRANSLATION_PROVIDER=gemini
SUPPORT_TRANSLATION_API_KEY=<your private Gemini API key>
SUPPORT_TRANSLATION_MODEL=gemini-3.5-flash-lite
```

An existing server-side `GEMINI_API_KEY` can be used instead. An OpenAI credential
is never used as a Gemini credential. The default model is a currently documented
Free-tier text model; actual access and quotas depend on the Google project and
supported region. Free-tier quotas are shared by keys in the same project, and
Google's unpaid-service data-use terms apply. Do not enable billing or change a
Google plan as part of this application configuration.

The dashboard retains Gemini 3.5 Flash-Lite, validated with the revised translation
instructions. Reconnecting with the existing key activates the default only after
both probes pass. A failed connection test retains the previous setting.
Previously saved model records remain readable without silently changing them.
The connection smoke checks reject the reported
Myanmar-looking nonsense and removal of the Chinese negation; they do not prove
every future translation is accurate. Review originals for consequential wording.
Google currently documents Free-tier input/output for this model at
https://aistudio.google.com/docs/models/gemini-3.5-flash-lite#pricing.

After the checked Gemini-capable image is deployed, validate the private settings
before activating them. This command uses only two synthetic support messages and
does not mount or read the production database. It must report two `PASS` results:

```sh
docker run --rm --env-file /opt/galone/app.env --entrypoint node \
  "$(docker inspect --format '{{.Image}}' galone-app)" \
  /app/api/scripts/check-support-translation.js
```

The API key is sent in the official Google API request header, never in a URL or
browser request. Failed/quota-exhausted translation leaves the original visible;
the application does not switch providers, models or paid plans automatically.

### OpenAI

For OpenAI, use these settings instead:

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

### Activate or disable

Protect the private environment file with mode `600`. After the synthetic checks
pass, recreate the application through the installed, checked deploy launcher:

When an existing managed `/data` runtime is mounted, container startup refuses a
different `TEST_DATA_ROOT`. An accidentally joined environment line must not
initialize and serve an empty database instead of the existing private database.

```sh
SSH_ORIGINAL_COMMAND="deploy $(cat /opt/galone/current-release.txt)" \
  /usr/local/sbin/galone-deploy
```

This uses the current checked image/revision and the launcher's backup, health
check and rollback flow. The image contains MySQL as well as the API, so this
briefly pauses service during the normal container restart. A failed activation
can return to the previous container; restore the previous environment settings
before a later deployment retry. Never print or paste `app.env` or an API key into
chat or deployment logs. The production key check and activation require the
operator's private key; simulated tests alone do not establish actual provider
access or translation quality.

Without a configured provider the dashboard reports that translation is not
connected. Messages and attachments continue to work normally. Setting
`SUPPORT_TRANSLATION_PROVIDER=off` disables automatic translation.

## Delivery and verification

- Messages are saved and acknowledged before translation is requested. A provider
  failure cannot roll back, block or duplicate the original chat message.
- Authenticated member, guest and staff routes authorize the conversation before
  retrieving a message. Only incoming messages can be translated.
- Only the quoted message text is submitted to the selected official Google or
  OpenAI API. Files,
  account/session tokens, user profiles and wallet records are not submitted.
- Numeric values, phone numbers, URLs, email addresses and references are masked
  before submission. Missing, duplicated or invented numeric values cause the
  translation to be rejected, leaving the original visible.
- Original/translated text is rendered as text. A message cannot supply tools,
  HTML or instructions for executing application operations.
- Successful translations are stored by message, target language and a hash of
  source text, provider, model and translation policy revision. A prompt/model
  change invalidates older output lazily as each message is viewed. No bulk
  retranslation or original-message edits occur. Disabling translation also stops
  serving cached translations through its API.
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
