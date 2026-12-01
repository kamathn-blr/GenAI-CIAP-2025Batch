# Summora AI – Developer REST API Specification (v1.0)

Turn Documents Into Knowledge with the official Summora AI REST API.

## Base URL
```
https://<YOUR_DEPLOYED_DOMAIN>/api/v1
```

## Authentication
All requests to `/api/v1/*` require an API Key supplied via the `Authorization` header:

```http
Authorization: Bearer sum_live_abcdef1234567890abcdef...
```

You can generate and manage API keys directly in the Summora AI dashboard under **Developer Platform -> API Keys**.
- API keys begin with the prefix `sum_live_`.
- Plaintext keys are revealed **only once** upon generation.
- Keys are hashed with HMAC-SHA256 and verified using constant-time comparison.

## Rate Limiting
- Default limit: **60 requests per minute** per API key.
- If you exceed this rate, the server returns status code `429 Too Many Requests`.

---

## Endpoints

### 1. Generate Summary
`POST /api/v1/summarize`

Generates an AI summary from document text or an existing `documentId`.

**Request Body (JSON):**
```json
{
  "documentId": "UUID (optional if text is provided)",
  "text": "Raw text content (optional if documentId is provided)",
  "type": "quick | detailed | bullet_points | section_wise | keywords | key_concepts | definitions | action_items | study_notes | faqs",
  "length": "short | medium | long",
  "language": "english | spanish | french | german | hindi | ...",
  "style": "academic | executive | casual | technical | bullet",
  "difficulty": "beginner | intermediate | advanced"
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "s8912-...",
    "title": "Document Summary",
    "summary_type": "detailed",
    "length": "medium",
    "language": "english",
    "style": "academic",
    "difficulty": "intermediate",
    "content": "Markdown formatted summary...",
    "key_points": ["Point 1", "Point 2", "Point 3"],
    "created_at": "2026-11-26T18:00:00.000Z"
  }
}
```

---

### 2. Upload / Submit Document
`POST /api/v1/documents`

Supports both `multipart/form-data` (file upload) and `application/json` (direct text).

**Option A: Multipart File Upload**
- Field `file`: Binary file (`.pdf`, `.docx`, `.txt`)
- Field `title`: (Optional) String

**Option B: JSON Text Submission**
```json
{
  "title": "Chapter 4 Summary",
  "text": "Full extracted text content..."
}
```

**Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "d290f1ee-...",
    "title": "Chapter 4 Summary",
    "file_name": "document.txt",
    "file_size": 24000,
    "mime_type": "text/plain",
    "character_count": 24000,
    "word_count": 3800,
    "created_at": "2026-11-26T18:00:00.000Z"
  }
}
```

---

### 3. List Documents
`GET /api/v1/documents`

Retrieves all documents owned by the caller.

**Query Parameters:**
- `search`: Filter by title substring
- `type`: `all | pdf | docx | txt`

---

### 4. Get Document Details
`GET /api/v1/documents/:id`

Retrieves document metadata and full extracted `text_content`.

---

### 5. Ask Question (AI Document Assistant)
`POST /api/v1/ask`

Queries the AI Assistant using the document as ground truth.

**Request Body (JSON):**
```json
{
  "documentId": "UUID",
  "question": "What are the core findings in section 2?"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "documentId": "UUID",
    "question": "What are the core findings in section 2?",
    "answer": "According to section 2..."
  }
}
```

---

### 6. Generate Study Tools
`POST /api/v1/generate`

Generates active recall questions, flashcards, revision notes, or FAQs.

**Request Body (JSON):**
```json
{
  "documentId": "UUID",
  "mode": "mcq | flashcards | revision_notes | faqs",
  "difficulty": "beginner | intermediate | advanced",
  "count": 5
}
```

---

### 7. Asynchronous Jobs
`POST /api/v1/jobs`
Creates a background summarization job and returns `202 Accepted`.

`GET /api/v1/jobs/:id`
Polls job execution state (`pending`, `processing`, `completed`, `failed`).

---

## HTTP Status Codes

| Code | Meaning | Description |
|---|---|---|
| `200` | OK | Request succeeded |
| `201` | Created | Resource successfully created |
| `202` | Accepted | Background job accepted for processing |
| `400` | Bad Request | Invalid JSON or unsupported parameter value |
| `401` | Unauthorized | Missing or invalid API key |
| `403` | Forbidden | Insufficient permissions |
| `404` | Not Found | Target document or job does not exist |
| `422` | Unprocessable Entity | Missing required fields or invalid file format |
| `429` | Too Many Requests | Rate limit exceeded (60 req/min) |
| `500` | Server Error | Internal server or Gemini processing failure |
