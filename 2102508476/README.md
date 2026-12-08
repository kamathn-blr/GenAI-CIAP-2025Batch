# Engineering Project Cost and Component Estimator

An AI-powered full-stack web application that helps engineering students and hardware/software developers estimate project components, approximate Indian Rupee (INR) pricing, total build budgets, cost-saving alternatives, and implementation plans using **Google Gemini AI** and a **deterministic backend cost engine**.

---

## Key Features

- **Modern SaaS UI**: Responsive React + Vite + Tailwind CSS interface with Light/Dark mode, linear-inspired cards, and interactive Recharts visualizations.
- **Structured Google Gemini AI Integration**: Uses the official `@google/genai` SDK on the backend with JSON schema enforcement (`responseSchema`) to generate structured Bills of Materials, tools/consumables, development costs, contingency %, and cost-reduction recommendations.
- **Approximate INR Pricing + Configurable Catalogue**: Anchors AI estimates against `backend/src/data/componentCatalogue.js` and explicitly labels AI-generated prices as approximate INR estimates (never fabricated live quotes).
- **Deterministic Backend Cost Engine**: All unit-price × quantity totals, subtotals, contingency buffers, and budget utilization metrics are calculated server-side (`backend/src/services/costCalculator.js`).
- **Interactive Editing & Exports**: Edit component quantities or prices inline, add/remove components, save updates to SQLite, download print-ready **PDF** reports, and export **CSV** Bills of Materials.
- **Project History & Side-by-Side Comparison**: Search/filter saved estimates, edit project metadata, delete builds, and compare up to 3 projects visually.
- **Context-Aware Gemini AI Assistant**: Ask follow-up questions like *"Can I complete this project within ₹5,000?"*, *"Suggest cheaper alternatives"*, or *"Explain how this component works"*.
- **Developer REST API, Bearer Auth & Webhooks**: Full REST API protected by SHA-256 HMAC-hashed Bearer API keys (`Authorization: Bearer YOUR_API_KEY`), interactive API Docs & Key Manager (`/api-docs`), and retry-enabled webhook delivery with HMAC signatures and delivery logs.

---

## Project Structure

```text
.
├── .env.example
├── README.md
├── backend/
│   ├── api/index.js                  # Vercel serverless entry point
│   ├── vercel.json
│   ├── .env.example
│   ├── package.json
│   ├── tests/api.test.js             # Automated integration & unit tests
│   └── src/
│       ├── app.js                    # Express app, Helmet, CORS, rate limiting
│       ├── server.js                 # Local Node server entry point
│       ├── config/env.js             # Environment variable loader
│       ├── data/componentCatalogue.js# Configurable INR baseline catalogue
│       ├── db/database.js            # SQLite persistence via node:sqlite
│       ├── middleware/
│       │   ├── auth.js               # Bearer API key + signed session auth
│       │   └── errorHandler.js       # Zod & AppError JSON handler
│       ├── services/
│       │   ├── costCalculator.js     # Deterministic INR calculation engine
│       │   ├── geminiService.js      # Official @google/genai integration
│       │   ├── projectService.js     # Project persistence CRUD
│       │   └── webhookService.js     # Webhook delivery, retries & logs
│       ├── controllers/              # Route controllers
│       ├── routes/apiRoutes.js       # REST API routes
│       └── utils/                    # Zod validators & custom errors
└── frontend/
    ├── index.html
    ├── vite.config.js
    ├── vercel.json
    ├── .env.example
    ├── package.json
    └── src/
        ├── App.jsx
        ├── index.css
        ├── context/ThemeContext.jsx
        ├── services/api.js
        ├── utils/
        │   ├── exporters.js          # PDF & CSV export generators
        │   └── formatters.js
        ├── components/
        │   ├── Navbar.jsx
        │   ├── Footer.jsx
        │   ├── ResultsDashboard.jsx  # KPIs, Recharts, inline BOM editor
        │   └── AiAssistant.jsx       # Gemini Q&A chat widget
        └── pages/
            ├── HomePage.jsx
            ├── EstimatorPage.jsx
            ├── HistoryPage.jsx
            ├── CataloguePage.jsx
            └── ApiDocsPage.jsx       # API docs, key manager & webhook tester
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js v22.5+** (tested on Node v26.8.2; uses built-in `node:sqlite`)
- A **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey)

### 1. Configure Backend Environment

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and set your Gemini API key and a strong session secret:

```env
PORT=5001
NODE_ENV=development
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
SESSION_SECRET=replace_with_random_64_char_hex
CORS_ORIGIN=http://localhost:5173
```

### 2. Install Dependencies & Start Backend

```bash
cd backend
npm install
npm run dev
```

The backend runs at `http://localhost:5001` (health check: `http://localhost:5001/api/health`).

### 3. Install Dependencies & Start Frontend

In a new terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. The Vite dev server automatically proxies `/api/*` requests to `http://localhost:5001`.

---

## Running Automated Tests

Run the backend unit and integration test suite (requires no external Gemini key to run auth, validation, calculator, SQLite CRUD, and live webhook tests):

```bash
cd backend
npm test
```

Build the frontend for production verification:

```bash
cd frontend
npm run build
```

---

## REST API & Authentication Quick Reference

External applications authenticate using a Bearer API key generated in the **API Docs** page (`/api-docs`) or via `API_KEYS` in `backend/.env`:

```bash
curl -X POST http://localhost:5001/api/estimate \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "projectName": "Smart Home Energy Monitor",
    "projectDescription": "ESP32 Wi-Fi AC power monitoring with OLED display",
    "domain": "IoT",
    "complexity": "Intermediate",
    "budgetInr": 6500,
    "requirements": "ESP32, PZEM-004T, 4-channel relay, OLED",
    "expectedFeatures": "Live wattage telemetry, overload cutoff"
  }'
```

### Implemented Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/health` | Backend health & Gemini status | Public |
| `GET` | `/api/catalogue` | Configurable INR component catalogue | Public |
| `POST` | `/api/estimate` | Generate Gemini estimate & save | Bearer Key |
| `GET` | `/api/estimate/:id` | Retrieve estimate by ID | Bearer Key |
| `GET` | `/api/projects` | List/filter saved projects | Bearer Key |
| `POST` | `/api/projects` | Save project & compute totals | Bearer Key |
| `PUT` | `/api/projects/:id` | Update project & recalculate | Bearer Key |
| `DELETE` | `/api/projects/:id` | Delete saved project | Bearer Key |
| `POST` | `/api/ai/chat` | Ask Gemini Engineering Assistant | Bearer Key |
| `POST` | `/api/webhooks/register` | Register a webhook URL | Bearer Key |
| `POST` | `/api/webhooks/test` | Send test webhook delivery | Bearer Key |
| `POST` | `/api/webhooks/estimate-completed` | Dispatch `estimate.completed` | Bearer Key |
| `GET` | `/api/webhooks/logs` | View webhook delivery logs | Bearer Key |

---

## Deployment Guide

### Option A: Vercel (Frontend) + Render / Railway (Recommended for Persistent SQLite Backend)

1. **Deploy Backend on Render (Free Tier) or Railway**:
   - Create a new **Web Service** pointing to the `backend/` root directory.
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Environment Variables:
     - `NODE_ENV=production`
     - `GEMINI_API_KEY=<your-gemini-key>`
     - `GEMINI_MODEL=gemini-2.5-flash`
     - `SESSION_SECRET=<random-hex-secret>`
     - `CORS_ORIGIN=https://your-frontend.vercel.app`
     - (Optional on Render disk / Railway volume) `DATABASE_PATH=/data/estimator.db`

2. **Deploy Frontend on Vercel**:
   - Import the repository in Vercel and set **Root Directory** to `frontend`.
   - Framework Preset: `Vite` (Build command `npm run build`, Output `dist`).
   - Add Environment Variable:
     - `VITE_API_BASE_URL=https://your-backend.onrender.com/api`
   - `frontend/vercel.json` handles SPA client-side routing rewrites automatically.

### Option B: Deploy Both Frontend & Backend on Vercel

`backend/vercel.json` and `backend/api/index.js` are pre-configured for Vercel Serverless Functions:
1. Create a Vercel project with Root Directory `backend`, add `GEMINI_API_KEY`, `SESSION_SECRET`, `CORS_ORIGIN`, and deploy.
   > **Note on Serverless Persistence**: Vercel serverless functions use an ephemeral `/tmp` filesystem, so SQLite data resets on cold starts. For permanent cloud persistence across serverless cold starts, host the backend on Render/Railway with a persistent disk or connect a hosted database.
2. Create a second Vercel project with Root Directory `frontend`, set `VITE_API_BASE_URL=https://your-backend-project.vercel.app/api`, and deploy.
