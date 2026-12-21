# Deployment and faculty review checklist

## Before deployment
- [ ] MongoDB connection works.
- [ ] Gemini API key is configured on backend only.
- [ ] Register and login work.
- [ ] Study plan generation works and persists in MongoDB.
- [ ] Task completion updates progress.
- [ ] Quiz generation and scoring work.
- [ ] AI assistant returns answers.
- [ ] API key generation works.
- [ ] Public API rejects missing/invalid API keys and accepts a valid key.
- [ ] Webhook receiver gets JSON events.
- [ ] API documentation is complete.

## Deploy
- [ ] Deploy backend to an approved Node.js host.
- [ ] Add backend environment variables on the host.
- [ ] Set `CLIENT_URL` to deployed frontend origin.
- [ ] Deploy frontend to Vercel.
- [ ] Set `VITE_API_URL` to deployed backend URL.
- [ ] Test the deployed app from a fresh browser session.

## Faculty review
- [ ] Demonstrate a new account.
- [ ] Generate a personalised study plan.
- [ ] Complete a task and show updated progress.
- [ ] Generate and attempt a quiz.
- [ ] Demonstrate API-key protected external endpoint.
- [ ] Demonstrate webhook event with a test receiver.
- [ ] Show API_DOCUMENTATION.md.
- [ ] Ask faculty for review before final repository submission.
