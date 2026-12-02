# CIA-P submission checklist

- [ ] Configure MongoDB Atlas and `.env` locally.
- [ ] Configure Gemini API key.
- [ ] Run `npm install`, `npm run check`, `npm run dev`.
- [ ] Execute tests in `docs/TEST_PLAN.md`; record actual outcomes.
- [ ] Deploy to Vercel and verify `/api/health`.
- [ ] Test registration, login, vault save/reload, backup restore.
- [ ] Test Gemini recommendation.
- [ ] Test the Gemini security assistant with generic questions only; do not enter secrets.
- [ ] Test API-key access and revocation.
- [ ] Test webhook signature and receiver.
- [ ] Add production environment variables in Vercel; never commit `.env`.
- [ ] Push final source to the faculty-designated Git repository only after approval.
- [ ] Complete the handwritten one-page report using `CIA-P_Report_OnePage.txt` and the prescribed faculty template.
- [ ] Demonstrate the live app to faculty and incorporate feedback.
