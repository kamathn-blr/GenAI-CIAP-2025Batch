# Expense Coach

A multi-user, rupee-based expense-tracking chatbot. You tell it what you spent; it records it in a real database, labels each purchase **Need / Want / Regret** relative to *your* budget, and coaches you with numbers that always come from your own data.

See `docs/superpowers/specs/` (design) and `docs/superpowers/plans/` (build plan).

## Run locally
```bash
python3.12 -m venv .venv && .venv/bin/pip install -r requirements.txt pytest respx
cp .env.example .env            # fill GROQ_API_KEY / GEMINI_API_KEY (never commit .env)
export DATABASE_URL=sqlite:///./local.db SECRET_KEY=dev
.venv/bin/python scripts/migrate.py
DEMO_PASSWORD=choose-one .venv/bin/python scripts/seed_demo.py
.venv/bin/uvicorn app.main:app --reload
```
Open http://localhost:8000.

## Tests
```bash
.venv/bin/pytest -q
```

## Deploy (Vercel + hosted Postgres)
Set `DATABASE_URL` (Postgres), `SECRET_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `LLM_PRIMARY`, `LLM_FALLBACK`, and optionally `GROQ_MODEL` / `GEMINI_MODEL` in the Vercel project, run `python scripts/migrate.py` against the hosted database, then `vercel --prod`.
