# AI StudyMate
Personalised Exam Preparation and Revision Planner — Gen AI Applications CIA-P

A full-stack student study planner with:
- JWT registration and login
- Gemini-powered personalised study plans
- Task completion tracking and progress dashboard
- Gemini-generated MCQ quizzes
- AI study assistant
- External API endpoints protected by API keys
- Outgoing webhook notifications
- API documentation

## Stack
- Frontend: React + Vite + plain CSS
- Backend: Node.js + Express
- Database: MongoDB Atlas / local MongoDB
- GenAI: Google Gemini API (`@google/generative-ai`)
- Authentication: JWT + bcrypt
- Deployment: Vercel frontend, Render/Railway backend (or another faculty-approved host)

## 1. Requirements
Install Node.js 20+ and npm. Create:
- A MongoDB database (MongoDB Atlas is easiest)
- A Gemini API key from Google AI Studio

## 2. Configure backend
```bash
cd backend
cp .env.example .env
npm install
```
Edit `backend/.env`:
```env
PORT=5000
MONGODB_URI=mongodb+srv://...
JWT_SECRET=replace_with_a_long_random_secret
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-2.0-flash
CLIENT_URL=http://localhost:5173
WEBHOOK_URL=
```
Never commit `.env`. It is ignored by Git.

Start backend:
```bash
npm run dev
```
Health check: http://localhost:5000/api/health

## 3. Configure frontend
Open another terminal:
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open the Vite URL shown (normally http://localhost:5173).

## 4. How to use
1. Register an account.
2. Add subjects, topics, exam date, daily study hours and preparation level.
3. Generate a personalised plan.
4. Mark tasks complete as you study.
5. Generate a quiz and submit answers.
6. Use the AI assistant to ask study questions.
7. In Integrations, generate an API key for external app access.

## 5. External API
Authenticated users can generate an API key from the Integrations section. The key is shown once; save it securely.

Example:
```bash
curl -X POST http://localhost:5000/api/public/plan \
  -H "Content-Type: application/json" \
  -H "x-api-key: YOUR_API_KEY" \
  -d '{"subjects":["Machine Learning"],"topics":["Decision Tree","K-Means"],"examDate":"2026-12-02","dailyHours":3,"level":"beginner"}'
```

See `API_DOCUMENTATION.md` for all routes, request/response examples and status codes.

## 6. Webhooks
Set `WEBHOOK_URL` in the backend `.env` to an HTTPS endpoint that accepts JSON POST requests.
The backend sends events when a plan is generated or a task is completed. The webhook payload contains:
```json
{
  "event": "task.completed",
  "occurredAt": "2026-11-26T10:00:00.000Z",
  "data": { "taskId": "...", "title": "...", "status": "completed" }
}
```
If no webhook URL is configured, the app still works; webhook delivery is skipped.

## 7. Deployment
### Backend
1. Push the `backend` folder to a Git repository.
2. Create a web service on Render/Railway or another approved host.
3. Set the environment variables from `.env.example` in the host dashboard.
4. Set `CLIENT_URL` to your deployed frontend URL.
5. Set the start command to `npm start`.

### Frontend
1. Deploy `frontend` to Vercel.
2. Set `VITE_API_URL` to your deployed backend URL, ending without a slash.
3. Redeploy after setting the variable.

Do not put Gemini or JWT secrets in frontend environment variables. Only `VITE_API_URL` belongs in the frontend.

## 8. Before submission
- Test register/login, plan generation, task updates, quizzes and assistant.
- Test API-key protected endpoint using Postman/curl.
- Configure a webhook receiver and test event delivery.
- Add screenshots to your report if required by faculty.
- Ask faculty to review before pushing final source to the designated class repository.
