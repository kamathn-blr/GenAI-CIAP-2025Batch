# CIA-P Project Report

**Student Name:** BOOPESH RAJ K R  
**USN:** 2102508454  
**Course:** Gen AI Applications (BTIN337)  
**Project Title:** Secure Password Manager with Password Strength Analysis  
**Application:** VaultGuard 2.0

## 1. Abstract
VaultGuard 2.0 is a full-stack password manager built with a responsive web frontend, Node.js/Express backend and MongoDB database. It provides account authentication, client-side encrypted credential storage, password generation, local password-strength and reuse analysis, Gemini-powered security recommendations and a security-education chatbot, API-key-protected access to encrypted vault data and signed webhooks. The vault master password remains in the browser and is not sent to the backend.

## 2. Objectives
- Develop a functional and responsive password manager.
- Protect saved credentials using authenticated encryption.
- Implement account authentication and persistent encrypted storage.
- Integrate Gemini directly through a server-side API.
- Expose documented REST API endpoints with API-key authentication.
- Implement webhook notifications for vault updates.
- Deploy the application using Vercel and MongoDB Atlas.

## 3. Technology Stack
Frontend: HTML5, CSS3, JavaScript and browser Web Crypto API. Backend: Node.js and Express. Database: MongoDB Atlas with Mongoose. Authentication: bcrypt password hashing and signed JWT in HttpOnly cookies. Encryption: AES-256-GCM with PBKDF2-HMAC-SHA-256 key derivation. GenAI: Google Gemini API. Hosting: Vercel.

## 4. System Methodology
A user creates an account using an email and account password. The server hashes the account password with bcrypt. The user separately chooses a vault master password. The browser derives a non-exportable AES-256 key using PBKDF2-SHA-256 with a random salt and 600,000 iterations. Each vault save is encrypted using AES-256-GCM with a fresh random initialization vector. Only the salt, IV and ciphertext are sent to Express and stored in MongoDB. During login, the user authenticates to the account and enters the vault master password to decrypt the vault locally.

## 5. Generative AI Integration
The backend integrates Google Gemini for recommendations and security education. The recommendations endpoint sends only aggregate numeric counts: total credentials, weak-password count and reused-password count. The chatbot sends a bounded user-provided conversation, but never attaches saved vault entries. Users are warned not to enter secrets or personal information. The Gemini API key is stored in the server environment and is not exposed in frontend code.

## 6. API and Webhook Implementation
The Express backend exposes documented endpoints for registration, login, vault read/write, Gemini advice, API-key management and webhook registration. External applications authenticate using a generated `x-api-key`. API keys are displayed once and stored as SHA-256 hashes. The external vault endpoint returns encrypted data only. When the vault changes, VaultGuard sends a JSON `vault.updated` webhook event with an HMAC-SHA-256 signature. API request/response examples and status codes are documented in `docs/API.md` and `docs/WEBHOOKS.md`.

## 7. Security Measures
Security controls include bcrypt password hashing, HttpOnly/SameSite cookies, rate limiting, Helmet headers, input validation, request size limits, client-side AES-GCM encryption, random salts and IVs, API-key hashing and HMAC-signed webhooks. The backend does not possess the vault encryption key. Gemini receives aggregate counts only.

## 8. Deployment
The application is structured for deployment on Vercel, with MongoDB Atlas as the database. Deployment requires configuring `MONGODB_URI`, `JWT_SECRET`, `COOKIE_SECURE`, `APP_ORIGIN` and `GEMINI_API_KEY` as environment variables. The deployment procedure and verification steps are provided in `docs/DEPLOYMENT.md`. A live deployment must be completed and tested using the student's own service accounts.

## 9. Conclusion and Future Scope
VaultGuard demonstrates full-stack application development, secure credential handling, direct GenAI API integration, REST API design, API-key authentication and webhooks. Future improvements include MFA, email verification, durable webhook retries, account recovery planning, security auditing, monitoring and independent penetration testing. This project is an educational prototype and is not a substitute for a professionally audited password manager.
