# COLLEGE PROJECT REPORT DRAFT
## Continuous Internal Assessment - Practical (CIA-P)
### Course: Generative AI Applications & Full-Stack Development

---

### Project Title:
**AI Code Converter: Bidirectional Java to Python and Python to Java Code Translation Using Google Gemini Large Language Models**

**Candidate Name:** [Your Name]  
**Register / Roll Number:** [Your Register Number]  
**Class / Section:** [e.g., B.Tech CSE / MCA - Semester VI]  
**Academic Year:** 2025–2026  
**Institution:** [Your College / University Name]  
**Department:** Department of Computer Science & Engineering  

---

### 1. Abstract
In modern software engineering, developers frequently encounter challenges when migrating codebases written in statically-typed languages like **Java** to dynamically-typed languages like **Python** (and vice versa). Traditional rule-based or AST-based (Abstract Syntax Tree) transpilers often struggle with semantic subtleties, idiomatic paradigms, library mapping, and exception handling.

This project presents **AI Code Converter**, a full-stack generative AI web application that performs bidirectional semantic translation between Java and Python using Google's **Gemini 3.5 Flash-Lite** large language model as the primary model, with automatic fallback to **Gemini 4 Hydrogen** when the primary model is unavailable. The system features a responsive developer workspace powered by the **Monaco Code Editor** with a lightweight fallback editor, a **Node.js/Express REST API** backend, a **MongoDB / In-Memory** conversion history store, code explanation and optimization endpoints, salted SHA-256 **API Key authentication**, and **HMAC-SHA256 signed webhooks** with SSRF (Server-Side Request Forgery) protection.

---

### 2. Objectives
1. **Bidirectional Code Conversion**: Translate Java source code into idiomatic Python 3 and Python 3 into Java with clean, structured output.
2. **Preservation of Semantics & Structure**: Aim to preserve variable semantics, control flows, data structures (Collections vs. Lists/Dicts), OOP inheritance, and exception handling.
3. **Developer-Centric UX**: Implement an interactive, dark-themed code editor with side-by-side comparison, instant language swapping, copy/download utilities, and preloaded code samples.
4. **Educational & Optimization Facilities**: Provide step-by-step code explanation and algorithmic complexity optimization (Big-O analysis) using structured prompt engineering.
5. **API Key Authentication & Webhook Security**: Protect REST API endpoints with salted SHA-256 API keys and signed session cookies, and secure outbound webhooks against SSRF vulnerabilities.
6. **Serverless Deployment**: Architect the application for deployment onto Vercel serverless infrastructure.

---

### 3. System Architecture & Methodology

```text
┌───────────────────────────────────────────────────────────┐
│                     PRESENTATION TIER                     │
│   React 18 + Vite + Tailwind CSS + Monaco Editor          │
└─────────────────────────────┬─────────────────────────────┘
                              │ HTTPS / REST (JSON)
┌─────────────────────────────▼─────────────────────────────┐
│                     APPLICATION TIER                      │
│   Node.js / Express.js REST API & Vercel Serverless       │
│   ├─ Helmet & CORS Security Guard                         │
│   ├─ Rate Limiting (IP Throttle)                          │
│   └─ SHA-256 Hashed API Key & Session Authenticator       │
└──────────────┬───────────────────┬───────────────────────┬┘
               │                   │                       │
┌──────────────▼──────────┐ ┌──────▼──────────┐ ┌──────────▼────────┐
│       AI SERVICE        │ │  DATA SERVICE   │ │  WEBHOOK ENGINE   │
│ Google GenAI SDK        │ │ MongoDB Atlas   │ │ HMAC-SHA256       │
│ Primary: Gemini 3.5     │ │ / In-Memory     │ │ SSRF Firewall     │
│   Flash-Lite            │ │   Fallback      │ │                   │
│ Fallback: Gemini 4      │ │                 │ │                   │
│   Hydrogen              │ │                 │ │                   │
└─────────────────────────┘ └─────────────────┘ └───────────────────┘
```

#### Key Technical Components:
- **Frontend**: Built with **React 18**, bundled with **Vite**, styled with **Tailwind CSS**, and utilizing the Microsoft **Monaco Editor** (`@monaco-editor/react`) for IDE-style editing.
- **Backend**: **Node.js** with **Express.js**, designed to operate both as a standalone HTTP server (`server/index.js`) and as a serverless function (`api/index.js`) for Vercel.
- **Generative AI Layer**: Google GenAI SDK (`@google/genai`) configured to invoke **Gemini 3.5 Flash-Lite** as the primary model with automatic fallback to **Gemini 4 Hydrogen** on recoverable errors (404/503), using structured system instructions to strip markdown code fences and return clean code output.
- **Persistence Layer**: Dual-mode storage featuring **MongoDB/Mongoose** when connection credentials are provided, with automatic fallback to bounded in-memory caching when MongoDB is unavailable.
- **Security & Dispatch**: Salted SHA-256 hash lookup for external API keys and signed HttpOnly session cookies; HMAC-SHA256 signature verification for outbound webhooks; and URL/IP/DNS validation blocking loopback, link-local, metadata, and private IP ranges to prevent SSRF vulnerabilities.

---

### 4. Implementation Details & Modules

1. **Dual Code Conversion Workspace**: Provides Monaco input and output panels with syntax highlighting for Java and Python, sample loading, file download, and language swapping.
2. **AI Code Transformation Engine (`/api/convert`)**: Validates input, constructs system prompts for idiomatic translation, strips extraneous markdown code blocks, logs execution metrics, and dispatches webhook events.
3. **Interactive Code Explainer (`/api/explain`)**: Produces structured plain-English breakdowns covering purpose, step-by-step logic, language-specific mechanics, and Big-O Time/Space complexity.
4. **Code Optimizer (`/api/optimize`)**: Refactors source code to improve time complexity, memory usage, and language idioms.
5. **Conversion History (`/api/history`)**: Logs past conversions with timestamps and language tags in **MongoDB Atlas** for persistent storage (with in-memory fallback when offline), allowing users to reload prior code snippets into the active workspace.
6. **Programmatic REST API & Authentication (`/api/auth/keys`)**: Enables third-party integration using `X-API-Key` or Bearer tokens, with raw secrets visible only once upon generation.
7. **Event-Driven Webhook Dispatcher (`/api/webhooks`)**: Delivers signed JSON event notifications upon conversion completion with built-in SSRF destination validation.
8. **Documentation & Configuration**: Includes project `README`, setup guide, API documentation, and `.env.example` template for local and serverless configuration.

---

### 5. Verification & Testing Results

#### Automated Checks
The automated backend test suite and frontend production build were executed after the final model and fallback updates:

| Check | Command | Result | Details |
| :--- | :--- | :---: | :--- |
| **Backend Test Suite** | `npm test` (`node --test server/tests/*.test.js`) | **81 Passed / 0 Failed** | **82 total tests**: **81 passed**, **0 failed**, **1 skipped** (live Gemini integration test skipped because no valid `GEMINI_API_KEY` was configured in the local `.env` environment). |
| **Frontend Production Build** | `npm run build` (`vite build`) | **Succeeded** | Vite compiled 56 modules into production bundles (`dist/index.html`, `dist/assets/index-*.css`, `dist/assets/index-*.js`) in 8.91s. |

#### Manually Tested Application Features
The deployed application at [https://ai-code-converter-chaithan.vercel.app/](https://ai-code-converter-chaithan.vercel.app/) was manually tested and demonstrated to faculty, receiving approval across the following features:
- **Java-to-Python conversion**
- **Python-to-Java conversion**
- **Code explanation**
- **Code optimization**
- **Persistent conversion history** backed by **MongoDB Atlas**

---

### 6. Conclusion
The **AI Code Converter** project demonstrates the practical application of Google Gemini Large Language Models in developer tooling. By combining a reactive frontend interface, API security safeguards, structured prompt engineering, and automatic primary-to-fallback model handling (**Gemini 3.5 Flash-Lite** → **Gemini 4 Hydrogen**), the system provides reliable bidirectional code translation between Java and Python. The application is deployed on Vercel at [https://ai-code-converter-chaithan.vercel.app/](https://ai-code-converter-chaithan.vercel.app/), connected to **MongoDB Atlas** for persistent conversion history, documented with a `README`, setup guide, API documentation, and `.env.example`, and has been demonstrated to and approved by faculty.

---

**Faculty Evaluator Signature:** ______________________  
**Date of Evaluation:** ______________________  
**Marks Awarded:** ______ / 20  
