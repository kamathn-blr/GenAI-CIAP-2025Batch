# Reportify AI – API Documentation

## 1. Overview

Reportify AI is an AI-powered report generation platform that uses Google Gemini to create professional reports and supports exporting reports into PDF and DOCX formats.

**Backend Base URL (Local):**
http://localhost:5000

## 2. Authentication

Protected API endpoints require an API key.

Pass your API key in the request header:

x-api-key: YOUR_REPORTIFY_API_KEY

Never share your API key publicly.

## 3. Available API Endpoints

| Method | Endpoint                | Authentication |
| ------ | ----------------------- | -------------- |
| GET    | /api/health             | No             |
| POST   | /api/generate-ai-report | No             |
| POST   | /api/generate-pdf       | No             |
| POST   | /api/generate-docx      | No             |
| GET    | /api/v1/test            | Yes            |
| POST   | /api/v1/generate-report | Yes            |

## 4. Health Check API

**Endpoint:** GET /api/health

Checks whether the backend is running.

Example response:

{
"success": true,
"message": "Reportify AI backend is running!"
}

## 5. AI Report Generation

**Endpoint:** POST /api/generate-ai-report

Request body:

{
"title": "Artificial Intelligence in Education",
"category": "Technology"
}

Example response:

{
"success": true,
"content": "Generated AI report content..."
}

## 6. PDF Generation

**Endpoint:** POST /api/generate-pdf

Request body:

{
"title": "Artificial Intelligence in Education",
"content": "Your report content..."
}

Response: Downloadable PDF file.

## 7. DOCX Generation

**Endpoint:** POST /api/generate-docx

Request body:

{
"title": "Artificial Intelligence in Education",
"content": "Your report content..."
}

Response: Downloadable Microsoft Word document.

## 8. API Authentication Test

**Endpoint:** GET /api/v1/test

Required header:

x-api-key: YOUR_REPORTIFY_API_KEY

Example success response:

{
"success": true,
"message": "Reportify AI API authentication successful!"
}

## 9. Protected AI Report Generation

**Endpoint:** POST /api/v1/generate-report

Required header:

x-api-key: YOUR_REPORTIFY_API_KEY

Request body:

{
"title": "Artificial Intelligence in Education",
"category": "Technology"
}

Example success response:

{
"success": true,
"title": "Artificial Intelligence in Education",
"category": "Technology",
"content": "Generated AI report content..."
}

## 10. Error Responses

### 400 – Bad Request

The report topic or content is missing.

### 401 – Unauthorized

The API key is missing or invalid.

### 500 – Internal Server Error

The server encountered an error while processing the request.

## 11. Technology Stack

- Node.js
- Express.js
- Google Gemini API
- PDFKit
- DOCX
- JavaScript
- React
- Vite

## 12. Local Development

Start the backend:

cd backend
npm run dev

Start the frontend in a separate terminal:

cd frontend
npm run dev

Backend:
http://localhost:5000

Frontend:
http://localhost:5173
