# AI StudyMate API Documentation

Base URL (local): `http://localhost:5001`

All request and response bodies use JSON unless noted.

## Health
### `GET /api/health`
No authentication.
Returns `200`:
```json
{ "status": "ok", "app": "AI StudyMate" }
```

## Authentication
### `POST /api/auth/register`
Request:
```json
{ "name": "Asha", "email": "asha@example.com", "password": "password123" }
```
Returns `201` with `{ "token": "...", "user": { "id": "...", "name": "...", "email": "..." } }`.
Possible status codes: `400` invalid input/email already registered, `500` server error.

### `POST /api/auth/login`
Request:
```json
{ "email": "asha@example.com", "password": "password123" }
```
Returns `200` with token and user. `401` for invalid credentials.

Use `Authorization: Bearer YOUR_JWT` for protected application routes.

## Study plans
### `POST /api/plans/generate` (JWT)
Request:
```json
{
  "subjects": ["Machine Learning"],
  "topics": ["Decision Tree", "Random Forest", "K-Means"],
  "examDate": "2026-12-02",
  "dailyHours": 3,
  "level": "beginner"
}
```
Returns `201` with a saved plan and generated schedule. `400` invalid input; `502` Gemini unavailable.

### `GET /api/plans` (JWT)
Returns the current user's saved plans.

## Tasks
### `PUT /api/tasks/:id` (JWT)
Request: `{ "status": "completed" }` or `{ "status": "pending" }`.
Returns updated task. `404` if task is not found.

## Quiz
### `POST /api/quiz/generate` (JWT)
Request: `{ "subject": "Machine Learning", "topic": "Decision Tree", "count": 5, "difficulty": "medium" }`
Returns generated multiple-choice questions.

### `POST /api/quiz/submit` (JWT)
Request: `{ "questions": [...], "answers": [0,2,1] }`
Returns score and answer explanations. The frontend retains the quiz questions while the user attempts it.

## AI assistant
### `POST /api/assistant/ask` (JWT)
Request: `{ "question": "Explain overfitting simply", "subject": "Machine Learning" }`
Returns `{ "answer": "..." }`.

## Progress
### `GET /api/progress` (JWT)
Returns `{ "total": 10, "completed": 4, "pending": 6, "completionPercent": 40 }`.

## Integrations / API key
### `POST /api/integrations/api-key` (JWT)
Creates a new API key and returns it once:
```json
{ "apiKey": "asm_...", "message": "Copy this key now. It will not be shown again." }
```
Creating a new key invalidates the previous key.

## Public API (API key required)
Send `x-api-key: YOUR_API_KEY`.

### `POST /api/public/plan`
Same request format as `/api/plans/generate`. Returns a generated plan but does not save it to a user account.

### `GET /api/public/progress`
Returns the API-key owner's progress summary.

## Webhooks
Set `WEBHOOK_URL` on the backend. The server sends `POST` JSON events:
- `study_plan.generated`
- `task.completed`

Webhook receiver should respond with a 2xx status. Delivery failures are logged and do not undo the original action.

## Error format
```json
{ "error": "Human-readable error message" }
```
Common status codes: `200` success, `201` created, `400` bad request, `401` unauthenticated/invalid API key, `404` not found, `429` rate limited by AI provider, `500` server error, `502` AI provider error.
