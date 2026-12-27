# ResumeForge

A portfolio-ready starter using Next.js (TypeScript), FastAPI, PostgreSQL, SQLAlchemy, and deterministic resume parsing. No OpenAI or other LLM dependency.

## Requirements
- Node.js 20+
- Python 3.11+
- SQLite for local development (included with Python), or PostgreSQL 15+

## Backend
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```
The backend uses the local SQLite file `backend/resumeforge_dev.db` by default. To use PostgreSQL, create the database and set `DATABASE_URL` in `backend/.env` to your PostgreSQL connection string.
API docs: http://127.0.0.1:8000/docs

## Frontend
```bash
cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```
Open http://localhost:3000.

The builder saves and reloads resume drafts through the backend API. Its API address is configured by `NEXT_PUBLIC_API_URL` in `frontend/.env.local`.

## Free public deployment

1. Deploy the API on Render using the repository's `render.yaml` Blueprint. The API uses the free instance and may take about a minute to wake after a period without traffic.
2. Deploy the `frontend` folder on Vercel, linked to this GitHub repository.
3. In the Vercel project settings, add `NEXT_PUBLIC_API_URL` with the public Render API URL, for example `https://resumeforge-api.onrender.com` (without a trailing slash), then redeploy.

Each visitor's resume draft stays in that visitor's browser. The free Render service has temporary storage, so its database copy can be cleared when the service restarts; users should keep the browser's local copy or export their resume.

## Current scope
- FastAPI health endpoint and SQLAlchemy database setup
- SQLite/PostgreSQL-compatible resume draft storage and save/load API
- Resume, education, project, experience, certification, skill, achievement and link models
- JWT access-token login foundation and password hashing
- Guest workspace token foundation
- PDF/DOCX upload with deterministic field extraction and editable import review
- Letter-size resume preview with print-to-PDF and Word-compatible DOC export
- Next.js landing page starter

This is a starter scaffold, not a finished production system. Before deployment, add migrations, complete CRUD APIs, refresh-token rotation, rate limiting, upload scanning, secure file storage, tests and deployment secrets.



backend 
cd C:\Users\Lenovo\Downloads\resumeforge_updated\Resume_Maker\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000




frontend 
cd C:\Users\Lenovo\Downloads\resumeforge_updated\Resume_Maker\frontend
npm install
if (!(Test-Path .env.local)) { Copy-Item .env.local.example .env.local }
npm run dev
