# MyFitSync — Your Personal Fitness Intelligence

**Author:** Souvik Bhattacharya  
**USN:** 2102508498

[![CI Pipeline](https://img.shields.io/badge/CI-Passing-brightgreen?style=flat-square&logo=githubactions)](.github/workflows/ci.yml)
[![Backend Tests](https://img.shields.io/badge/Pytest-42%20Passed%20(86.45%25%20Cov)-emerald?style=flat-square&logo=pytest)](backend/tests)
[![Frontend Tests](https://img.shields.io/badge/Vitest-15%20Passed-blue?style=flat-square&logo=vitest)](frontend/src/tests)
[![E2E Integration](https://img.shields.io/badge/E2E%20Stack-11%2F11%20Criteria%20Passed-success?style=flat-square)](scripts/test_e2e.py)
[![Database](https://img.shields.io/badge/Database-PostgreSQL%2016%20%7C%20Supabase-336791?style=flat-square&logo=postgresql)](docs/SUPABASE_RENDER_VERCEL.md)
[![Python](https://img.shields.io/badge/Python-3.11-3776AB?style=flat-square&logo=python)](backend/)
[![React](https://img.shields.io/badge/React-18%20(Vite)-61DAFB?style=flat-square&logo=react)](frontend/)

MyFitSync is a secure, containerized fitness intelligence platform where athletes log workouts, nutrition, and daily recovery in plain English. Unlike stochastic LLM logging that hallucinates reps or weights, MyFitSync pairs an **offline, deterministic rule-based NLP pipeline** with **verified PostgreSQL 16 / Supabase persistence** and **peer-reviewed sports science formulations**.

## Local Development

MyFitSync is a fitness and nutrition tracker with workout logging, recovery insights, meal logging, and an AI coach.

### Backend

Use Python 3.11+ and a local PostgreSQL database. Configure these variable names in your local environment before starting the API: `DATABASE_URL`, `DB_SSLMODE`, `SECRET_KEY`, `GROQ_API_KEY`, `USDA_API_KEY`, and `ALLOWED_ORIGINS`. The sample `.env.example` contains placeholders only; replace them locally and never commit a real `.env` file.

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Frontend

Use Node.js 20+ and configure `VITE_API_BASE_URL` in your local environment.

```bash
cd frontend
npm ci
npm run dev
```

---

## Key Capabilities

- **Deterministic Plain-English NLP:** Fast ($<5\text{ ms}$), deterministic parsing of multi-intent status updates (e.g. `"Squats 100 kg 5 reps 3 sets @ 8, ate 2200 kcal with 160g protein, slept 7 hours"`).
- **Sports Science Engine:**
  - **Estimated 1RM:** Primary Brzycki formula ($\le 10$ reps), Wathan formula secondary, capped with warning for reps 11–12, null for reps $>12$, strict rejection $\ge 37$.
  - **Training Volume & RIR:** Set volume ($\text{weight} \times \text{reps} \times \text{sets}$) and Reps in Reserve ($10 - \text{RPE}$).
  - **Acute:Chronic Workload Ratio (ACWR):** 7-day acute volume divided by 28-day chronic volume using rolling averages, with zero-division protection, a strict $\ge 14\text{ day}$ history guard, and a mandatory clinical disclaimer.
  - **Atwater Macro Verification:** 4/4/9 kcal/g split with automatic flag for $>10\%$ discrepancy against logged calories.
- **Enterprise PostgreSQL 16 & Supabase Integration:** Full transactional migrations via Alembic, database check constraints, B-tree indexes, `ON DELETE CASCADE`, SSL encryption (`sslmode=require`), and connection pool recycling.
- **Strict Multi-Tenant Isolation:** User PKs are RFC 4122 v4 UUIDs; any access to another athlete's resource yields a strict **HTTP 404 Not Found** (never 403 Forbidden).
- **Responsive Dark/Light UI:** Modern React 18 SPA built with Vite, Tailwind CSS, Lucide icons, and accessible Recharts data visualizations.
- **Cloud-Ready Deployment:** Native deployment support for **Supabase** (PostgreSQL), **Render** (FastAPI backend), and **Vercel** (React frontend).

---

## Quickstart (Docker Compose)

### 1. Prerequisites
- Docker Engine 24.0+ & Docker Compose v2.20+
- Python 3.11+ and Node.js 20+ (for local host development)

### 2. Launch the Development Stack
```bash
# Clone the repository
cd 2102508498

# Start PostgreSQL 16, Backend API, and Frontend dev server
docker compose -f docker/docker-compose.yml up -d
```

### 3. Apply Schema Migrations
```bash
docker compose -f docker/docker-compose.yml exec backend alembic upgrade head
```

### 4. Seed Demo Athletic History (28 Days)
```bash
python3 scripts/seed_demo.py
```
- Demo account: create locally by running the seed script.
- Isolated demo account: create locally by running the seed script.

### 5. Access the Platform
- **Frontend Web UI:** [http://localhost:3000](http://localhost:3000)
- **Backend API Docs (Swagger UI):** [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Health Check:** [http://localhost:8000/api/v1/health/ready](http://localhost:8000/api/v1/health/ready)

---

## Running the Automated Test Suites

### 1. Run Complete End-to-End Stack Integration Test
Exercises the full lifecycle (registration, multi-intent chat, idempotency, sports science verification, DB persistence, dashboard metrics, mutation, and strict cross-user 404 isolation) against the running PostgreSQL stack:
```bash
python3 scripts/test_e2e.py
```
Output: **ALL 11 END-TO-END INTEGRATION TEST CRITERIA PASSED!**

### 2. Run Backend Unit & Integration Tests (Pytest)
```bash
docker exec -w /app myfitsync_backend pytest tests/ -v --cov=app --cov-fail-under=85
```
Output: **42 passed in 9.77s (86.45% coverage)**.

### 3. Run Frontend Unit & Component Tests (Vitest)
```bash
cd frontend && npm test
```
Output: **15 passed in 1.43s**.

### 4. Run Code Quality & Linting
```bash
# Backend linting and formatting
docker exec myfitsync_backend ruff check /app
docker exec myfitsync_backend ruff format --check /app
docker exec -w /app myfitsync_backend mypy --explicit-package-bases app

# Frontend production build
cd frontend && npm run build
```

---

## Environment Variables Reference

Set the following names in your local environment as needed. This document does not contain environment values.

- Backend: `ENVIRONMENT`, `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSLMODE`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `ALLOWED_ORIGINS`, `BACKEND_PORT`, `FRONTEND_PORT`, `GROQ_API_KEY`, `USDA_API_KEY`.
- Frontend: `VITE_API_BASE_URL`.

## Documentation Index

- [Supabase, Render & Vercel Deployment Guide](docs/SUPABASE_RENDER_VERCEL.md)
- [System Architecture & Diagrams](docs/ARCHITECTURE.md)
- [REST API Specification](docs/API_SPECIFICATION.md)
- [Deterministic NLP Grammar Guide](docs/NLP_GRAMMAR.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
- [Disaster Recovery & Backup Procedures](docs/DISASTER_RECOVERY.md)
- [Architectural Decision Records (ADRs)](docs/DECISIONS.md)
- [Audit & Project Progress Log](docs/PROGRESS.md)
- [Master Implementation Report](docs/IMPLEMENTATION_REPORT.md)

---

## License

This project is licensed under the MIT License — see the [LICENSE](file:///Users/souvikbhattacharya/Desktop/MyFitSync/LICENSE) file for details.
