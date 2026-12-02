# AI Code Converter - Beginner Setup & Installation Guide

This guide walks you step-by-step through setting up, configuring, running, and deploying the **AI Code Converter** application on your machine.

---

## 1. Prerequisites

Before starting, ensure you have the following installed on your computer:
1. **Node.js** (v18 or higher recommended; v20/v22/v25 supported).
   - Check in terminal: `node -v`
   - Download if needed: [https://nodejs.org/](https://nodejs.org/)
2. **Git** (optional, recommended for GitHub & Vercel deployment).
   - Check in terminal: `git --version`

---

## 2. Obtaining a Free Google Gemini API Key

The application uses Google's official Gemini Generative AI SDK to convert, explain, and optimize code. You can obtain a free API key in under 2 minutes:

1. Open your web browser and navigate to:  
   👉 **[https://aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)**
2. Sign in with your standard Google / Gmail account.
3. Click the blue button labeled **"Create API key"** (or **"Get API key"**).
4. Select or create a Google Cloud project when prompted.
5. Copy the generated key string (starts with `AIzaSy...`).
6. Keep this key private. **Never share it or commit it to GitHub.**

---

## 3. Configuring Environment Variables

In the root directory of the project, you will find a file named `.env.example`.

1. Open your terminal in the project directory:
   ```bash
   cd c:\Users\chait\Downloads\AI-Code-Converter
   ```

2. Make a copy of `.env.example` named `.env`:
   - On Windows PowerShell:
     ```powershell
     Copy-Item .env.example .env
     ```
   - On macOS / Linux:
     ```bash
     cp .env.example .env
     ```

3. Open the `.env` file in your text editor (such as VS Code or Notepad) and paste your Gemini API key:
   ```env
   # Server Configuration
   PORT=5000
   NODE_ENV=development

   # PASTE YOUR KEY HERE:
   GEMINI_API_KEY=AIzaSyYourActualKeyHere

   # Default model (can also use gemini-1.5-flash)
   GEMINI_MODEL=gemini-2.5-flash

   # MongoDB Connection (Optional: leave empty to use in-memory history)
   MONGODB_URI=

   # Security & Authentication
   API_SECRET_SALT=my-college-project-secret-salt-2026
   DEFAULT_API_KEY=ai_converter_dev_key_2026
   WEBHOOK_SECRET=my-webhook-secret-key-2026

   # Rate Limits
   RATE_LIMIT_WINDOW_MS=900000
   RATE_LIMIT_MAX=100
   ```

> **Note on MongoDB**: If you don't have MongoDB installed, don't worry! Leave `MONGODB_URI=` blank. The application will automatically use high-performance in-memory storage for conversion history with zero crashes.

---

## 4. Installing Dependencies

Run the one-step installer from the project root:

```bash
npm run install:all
```

*Or install both manually:*
```bash
# 1. Install root & backend packages:
npm install

# 2. Install frontend packages:
npm install --prefix client
```

---

## 5. Running the Application Locally

To start both the backend server and frontend development server simultaneously with a single command:

```bash
npm run dev
```

You will see output in the terminal:
```text
[SERVER] 🚀 AI Code Converter Server
[SERVER]    Running on:  http://localhost:5000
[SERVER]    Gemini API:  ✅ Configured
[SERVER]    MongoDB:     ⚠️ Not configured (using in-memory history)
[CLIENT] VITE v6.1.1  ready in 450 ms
[CLIENT] ➜  Local:   http://localhost:5173/
```

- Open **[http://localhost:5173](http://localhost:5173)** in your browser to use the application!
- Any changes you make to the code will reload automatically with Hot Module Replacement (HMR).

---

## 6. Running Automated Tests

To run the automated test suite verifying endpoints, authentication, SSRF security, and error handling:

```bash
npm test
```

Expected result:
```text
ℹ tests 35
ℹ suites 12
ℹ pass 34
ℹ fail 0
ℹ skipped 1
```

---

## 7. Building for Production

To test the production build locally:

```bash
npm run build
```

This compiles React and Tailwind CSS into the optimized `client/dist/` directory.

To test the compiled production build with the Node.js server:
```bash
npm start
```
Then open `http://localhost:5000`.

---

## 8. Deploying to Vercel (Live Hosting)

The repository is pre-configured with `vercel.json` and a serverless entry point at `api/index.js`.

### Method A: Deploy via GitHub & Vercel Dashboard (Recommended)

1. **Initialize Git & Push to GitHub:**
   ```bash
   git init
   git add .
   git commit -m "feat: complete AI Code Converter application"
   git branch -M main
   git remote add origin https://github.com/your-username/AI-Code-Converter.git
   git push -u origin main
   ```

2. **Connect to Vercel:**
   - Log into [https://vercel.com](https://vercel.com).
   - Click **"Add New..."** → **"Project"**.
   - Select your GitHub repository `AI-Code-Converter`.
   - In **Environment Variables**, add:
     - `GEMINI_API_KEY`: *(Your Google AI Studio key)*
     - `GEMINI_MODEL`: `gemini-2.5-flash`
     - `NODE_ENV`: `production`
   - Click **"Deploy"**.

### Method B: Deploy via Vercel CLI

```bash
# 1. Install Vercel CLI globally
npm i -g vercel

# 2. Login to Vercel
vercel login

# 3. Deploy
vercel --prod
```

When prompted, follow the default choices. Vercel will build `client/dist` and mount `/api/*` to the serverless function.

---

## 9. Troubleshooting Common Issues

| Issue | Cause | Solution |
| :--- | :--- | :--- |
| **"Gemini API key is not configured"** | `.env` file is missing or `GEMINI_API_KEY` is empty | Open `.env` and paste your key from Google AI Studio. Restart server. |
| **Port 5000 already in use** | Another application is using port 5000 | Change `PORT=5001` in `.env` and restart. |
| **Monaco Editor not loading** | Slow internet or offline environment | Monaco loads workers asynchronously. Ensure your internet connection is active on initial load. |
| **API key 401 error in curl** | Missing Bearer token or invalid key | Pass `-H "Authorization: Bearer <key>"` or use the dev key `ai_converter_dev_key_2026`. |
