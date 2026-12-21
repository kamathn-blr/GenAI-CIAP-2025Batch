# VaultGuard test plan

Use dummy credentials only. Record actual results during your demo; do not mark tests passed until you execute them.

| ID | Test | Expected result |
|---|---|---|
| T01 | Register valid account (12+ character password) | HTTP 201; session cookie; account created |
| T02 | Register same email again | HTTP 409 |
| T03 | Register with short password | HTTP 400 |
| T04 | Login with incorrect password | HTTP 401 |
| T05 | Login with correct account password and correct vault master password | Vault decrypts and dashboard appears |
| T06 | Login with incorrect vault master password | Vault remains locked; no plaintext is shown |
| T07 | Add/edit/delete a dummy credential | Encrypted vault updates in MongoDB |
| T08 | Inspect MongoDB vault record | Only salt, IV and ciphertext are present |
| T09 | Reload and unlock | Credentials restore after successful decryption |
| T10 | Export and restore encrypted backup | Backup restores with correct master password |
| T11 | Generate password | Random password generated locally |
| T12 | Gemini advice | Only aggregate counts sent; no credential data sent |
| T13 | Call external API without key | HTTP 401 |
| T14 | Call external API with valid key | HTTP 200; encrypted payload only |
| T15 | Revoke API key then reuse it | HTTP 401 |
| T16 | Register webhook then save vault | Signed `vault.updated` POST received |
| T17 | Exceed the unsuccessful login or registration rate limit | HTTP 429 with `Retry-After`; successful requests do not consume the failure quota |
| T18 | Request unknown API path | HTTP 404 |
| T19 | Ask the Gemini security assistant a generic security question | HTTP 200; concise answer; saved vault data is not included in the request |
| T20 | Send invalid/oversized chat history | HTTP 400; request is rejected |
| T21 | Use chatbot without a configured Gemini key | HTTP 503 with a clear configuration message |
| T24 | Gemini model is overloaded or free-tier quota is exhausted | One transient retry, then HTTP 503 with `GEMINI_TEMPORARILY_UNAVAILABLE` and `Retry-After` |
| T22 | Toggle password visibility in the credential form | Password is masked by default and can be explicitly revealed/hidden |
| T23 | Sign in and unlock the vault | Account and vault master passwords are entered separately in masked fields; no browser prompt is used |

## Manual security checks

- Verify `.env` is excluded by `.gitignore`.
- Verify production cookies are HttpOnly, Secure and SameSite=Strict.
- Verify no plaintext vault data appears in network requests or database.
- Verify the Gemini request contains only the aggregate numeric counters.
- Verify API keys are displayed once and only hashes are stored.
- Verify webhook signature against the raw event body.
