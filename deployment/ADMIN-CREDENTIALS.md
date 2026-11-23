# Admin and staff password storage

New owner/admin and Live, Finance and Customer Service staff passwords use the
versioned `galone-admin-bcrypt-sha256-v1:` format. A domain-separated SHA-256
digest of the entire original UTF-8 password is passed to bcrypt at cost 12.
Passwords are neither trimmed nor Unicode-normalized. Existing creation/reset
limits remain 16–128 UTF-16 code units; login retains its 200-unit upper bound.
Malformed Unicode input is rejected before hashing.

An unprefixed legacy bcrypt hash does not record whether the original password
exceeded bcrypt's 72-byte limit. Consequently, legacy login inputs **at or above
72 UTF-8 bytes are rejected**, including an exact 72-byte prefix. Accepting that
prefix or migrating on an ambiguous long-password login would retain the
original vulnerability. Legacy passwords shorter than 72 bytes remain usable.
An affected account needs an explicit owner-authorized password reset through
the existing account form; the reset stores the new format and invalidates old
sessions using the existing session-version rule.

Login returns the same localized reset hint for any invalid boundary/long input,
including an unknown username, so it does not identify legacy accounts.
Deployment does not rewrite password rows, rotate managed bootstrap credentials,
reset real accounts, or invalidate sessions by itself. Existing managed staff
bootstrap records are preserved; only new bootstrap inserts use the new format.

The separate player-password format and player login policy are unchanged.

Verification uses local helper/isolated Fastify tests and a guarded disposable
SQL/HTTP suite. No production credentials or accounts are used by those tests.
