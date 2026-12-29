# FOCUS — AI + Reinforcement Learning Task Manager

FOCUS is a small full-stack productivity app demonstrating four related technologies:

- **Generative AI:** optional Gemini-powered task breakdowns, descriptions, summaries, and categorization. Rule-based responses remain available without a Gemini key.
- **Reinforcement learning:** a persistent Q-learning agent ranks pending tasks and updates its policy from completion feedback.
- **Advanced machine learning:** a scikit-learn Random Forest estimates task completion risk from due date, priority, workload, and completion history.
- **Cloud computing:** FastAPI serves the UI and API together; SQLAlchemy uses local SQLite by default and supports PostgreSQL through `DATABASE_URL`. A Docker image is included for cloud container services.

The Random Forest is trained on reproducible synthetic examples to make the demo work immediately. It is an educational baseline, not a production model trained on real user outcomes.

## Run locally (Windows PowerShell)

From the project directory:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
python -m uvicorn main:app --app-dir backend --reload
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). API documentation is at `/api/docs`; `/health` confirms service readiness. The default SQLite database is `backend\focus.db`.

To enable Gemini, create `backend\.env` and set `GEMINI_API_KEY` to a key from Google AI Studio. The app does not require the key to run; an empty or unchanged placeholder key uses the local fallback without making Gemini requests.

Run the backend tests from the project directory with `python -m pytest`.

## Cloud deployment

Build and run the same container locally:

```powershell
docker build -t focus .
docker run --name focus -p 8000:8000 -v focus-data:/data focus
```

For a cloud container service, deploy this repository's `Dockerfile` and configure:

- `PORT`: use the port supplied by the platform (the container defaults to `8000`).
- `DATABASE_URL`: preferably a managed PostgreSQL URL. Standard `postgres://` and `postgresql://` URLs are normalized to the Psycopg 3 driver.
- `GEMINI_API_KEY`: optional; omit to use the built-in fallback.

The default container database is SQLite at `/data/focus.db`; attach persistent storage at `/data` if using SQLite. Managed PostgreSQL is preferable for multi-instance deployments.

## Architecture

```text
Browser (index.html + app2.js)
            │ same origin
            ▼
FastAPI ─── SQLAlchemy ─── SQLite / PostgreSQL
   ├── /api/ai/*  Gemini or local fallbacks
   ├── /api/rl/*  Q-learning recommendations and feedback
   └── /api/ml/*  Random Forest status and risk inference
```
