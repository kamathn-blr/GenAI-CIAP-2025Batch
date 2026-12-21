
# CodeMind AI
### AI-Powered Code Debugging and Error Explanation Assistant

CodeMind AI is an AI-powered application that helps developers identify programming errors, understand their root causes, and generate corrected code using Google's Gemini API.

The application provides an interactive code editor, AI debugging, error explanations, debugging history, API Playground, API documentation, and secure REST API integration.

---

## Features

- **AI Code Debugging:** Analyze source code and identify programming errors.
- **Error Explanation:** Understand error messages and their possible causes.
- **Automatic Code Correction:** Generate suggested corrected code.
- **Multiple Languages:** Python, JavaScript, Java, C, and C++.
- **Debug History:** Review previous debugging sessions.
- **API Playground:** Test API requests and inspect JSON responses.
- **REST API:** Integrate CodeMind AI with external applications.
- **Webhook Receiver:** Accept debugging-completion webhook events.
- **API Key Authentication:** Protect API endpoints using an API key.
- **Security:** Request validation, rate limiting, Helmet, and CORS.
- **Responsive Interface:** Access the application on desktop and mobile devices.

---

## Technology Stack

### Frontend
- React
- Vite
- JavaScript
- CodeMirror

### Backend
- Node.js
- Express.js
- REST API
- Google Gemini API
- @google/genai

### Security and Tools
- dotenv
- Helmet
- CORS
- express-rate-limit
- Node.js Test Runner

---

## Project Structure

```text
CodeMindAI/
├── public/
├── src/
│   ├── components/
│   ├── pages/
│   └── ...
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── scripts/
│   ├── services/
│   ├── tests/
│   └── utils/
├── .env
├── .env.example
├── .gitignore
├── package.json
├── vite.config.js
└── README.md
```

---

## Installation and Setup

### 1. Requirements

Install the following:

- Node.js
- npm
- Visual Studio Code
- Google Gemini API key

### 2. Clone the Repository

```bash
git clone https://github.com/kamathn-blr/GenAI-CIAP-2025Batch.git
cd GenAI-CIAP-2025Batch
```

If you are using the existing local project, open its folder instead.

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root.

Add the following configuration:

```env
PORT=5001
NODE_ENV=development

GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_supported_gemini_model

APP_API_KEY=your_secure_application_api_key

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

Replace the example values with your own credentials.

**Important:** Never upload `.env` or expose API keys in frontend code or public repositories.

### 5. Start the Application

Start the backend:

```bash
npm run server:start
```

Start the frontend in another terminal:

```bash
npm run dev
```

Open:

```text
http://localhost:5173
```

The backend runs on the configured port, normally:

```text
http://localhost:5001
```

---

## Available Commands

| Command | Description |
|---|---|
| `npm run dev` | Starts the frontend |
| `npm run server:start` | Starts the backend |
| `npm run server:dev` | Starts backend in watch mode |
| `npm run dev:full` | Starts frontend and backend together |
| `npm run build` | Builds the frontend |
| `npm run preview` | Previews the production frontend |
| `npm run lint` | Runs ESLint |
| `npm test` | Runs backend API tests |
| `npm run check:gemini` | Checks Gemini connectivity |

---

## REST API Documentation

All protected endpoints require API key authentication.

### Authentication

Include the following header:

```http
X-API-Key: YOUR_APP_API_KEY
```

Set the request content type:

```http
Content-Type: application/json
```

### 1. Health Check

**Endpoint**

```http
GET /api/health
```

Checks backend health.

This endpoint does not require API key authentication.

### 2. Get Supported Languages

**Endpoint**

```http
GET /api/languages
```

**Authentication:** Required.

Returns the supported programming languages.

### 3. Debug Source Code

**Endpoint**

```http
POST /api/debug
```

**Authentication:** Required.

**Request Body**

```json
{
  "language": "Python",
  "code": "numbers = [10, 20, 30]\nprint(numbers[5])"
}
```

**Successful Response**

```json
{
  "success": true,
  "data": {
    "summary": "An indexing error was identified.",
    "hasErrors": true,
    "rootCause": "The requested index is outside the list range.",
    "whyItOccurs": "The list contains only three elements.",
    "suggestedSolution": "Use a valid list index.",
    "correctedCode": "numbers = [10, 20, 30]\nprint(numbers[2])",
    "debuggingRecommendations": []
  }
}
```

The response above illustrates the response structure. Actual analysis depends on the submitted code and Gemini response.

### 4. Explain an Error

**Endpoint**

```http
POST /api/explain
```

**Authentication:** Required.

**Request Body**

```json
{
  "language": "Python",
  "errorMessage": "IndexError: list index out of range"
}
```

An optional `code` field can also be included.

Returns an AI-generated explanation of the error.

### 5. Receive Debugging Webhook

**Endpoint**

```http
POST /api/webhooks/debug-completed
```

**Authentication:** Required.

**Request Body**

```json
{
  "event": "debug.completed",
  "eventId": "codemind-test-001",
  "data": {
    "language": "Python",
    "status": "completed",
    "message": "Debugging completed successfully"
  }
}
```

**Successful Response**

HTTP Status: `202 Accepted`

```json
{
  "success": true,
  "message": "Webhook received successfully.",
  "data": {
    "received": true,
    "event": "debug.completed",
    "eventId": "codemind-test-001",
    "receivedAt": "2026-11-30T00:00:00.000Z"
  }
}
```

The webhook endpoint validates and acknowledges incoming events. It currently does not send outbound webhook notifications.

---

## HTTP Status Codes

| Status Code | Description |
|---|---|
| 200 | Request successful |
| 202 | Webhook accepted |
| 400 | Invalid request or validation error |
| 401 | Missing or invalid API key |
| 403 | Request origin not allowed |
| 404 | Endpoint not found |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 503 | Required service configuration unavailable |

---

## API Security

CodeMind AI includes the following security mechanisms:

- API key authentication using the `X-API-Key` header.
- Secure environment variable configuration.
- Request validation and input length restrictions.
- Rate limiting to prevent excessive requests.
- Helmet security headers.
- CORS origin restrictions.
- JSON request body size restrictions.
- Centralized error handling.

Default configured limits include:

- Maximum code length: 100,000 characters.
- Maximum error message length: 10,000 characters.
- General API rate limit: 120 requests per 15 minutes.
- Analysis rate limit: 10 requests per minute.

---

## Testing

Run the backend API test suite:

```bash
npm test
```

Check Gemini connectivity:

```bash
npm run check:gemini
```

Build the frontend:

```bash
npm run build
```

---

## Deployment

The application is designed for deployment using a hosting platform that supports the React frontend and Node.js backend.

Before deployment:

1. Configure the production Gemini API key.
2. Configure a strong application API key.
3. Set the production CORS origins.
4. Configure the frontend API proxy or production API URL.
5. Verify backend and frontend deployment.
6. Test protected endpoints and webhook requests.

Do not expose private environment variables in the frontend bundle.

---

## Future Enhancements

- Persistent server-side debugging history.
- Outbound webhook notifications.
- More programming language support.
- User accounts and authentication.
- Advanced debugging analytics.

---

## Project Information

**Project Name:** CodeMind AI

**Project Title:** Code Debugging and Error Explanation Assistant

**Category:** Generative Artificial Intelligence

**AI Provider:** Google Gemini API

**Purpose:** To simplify code debugging and help developers understand and resolve programming errors using generative AI.

---

## License

This project is developed for academic purposes as part of the Generative AI CIA-P assignment.
