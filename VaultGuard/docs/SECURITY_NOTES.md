# Security notes and limitations

## Implemented controls

- Account passwords hashed using bcrypt (12 rounds); never stored in plaintext.
- Signed 12-hour JWT session in an HttpOnly, SameSite=Strict cookie; Secure in production.
- Login/register rate limiting and global API rate limiting.
- Helmet security headers; JSON request size limit; Zod input validation.
- Vault encryption occurs in the browser using Web Crypto AES-256-GCM (256-bit key) and PBKDF2-HMAC-SHA-256 (600,000 iterations), unique salt and random 96-bit IV per save.
- The master password is not transmitted to the backend. MongoDB stores ciphertext only.
- API key values are random and shown once; SHA-256 hashes are stored. Keys can be revoked and have scopes.
- Webhook payloads are HMAC-SHA-256 signed; the signing secret is encrypted at rest using AES-256-GCM with a key derived from the server JWT secret.
- The recommendations endpoint sends aggregate counts only. The chatbot sends a bounded user-provided conversation to Gemini, but never attaches saved vault data; the UI warns users not to enter secrets.

## Important limitations to disclose

This is an educational prototype and has not undergone independent security review. It does not include MFA, email verification, account recovery, durable webhook retries, key rotation, a breach-password database, a formal password-cracking estimator or a hardened CSRF token system. SameSite=Strict and same-origin deployment reduce cross-site request risk, but production hardening should include explicit origin/CSRF defenses. Webhook URL validation should be expanded with robust DNS/IP checks to mitigate DNS rebinding and private-network SSRF. Treat user-entered chatbot messages as data disclosed to Google Gemini; never send secrets. Avoid storing real high-value credentials until reviewed by a security professional.

A compromised endpoint, browser extension, malicious same-origin script, keylogger or unlocked device can expose credentials. A weak master password may be vulnerable to offline guessing if an attacker obtains the ciphertext. A forgotten master password cannot be reset by the server.
