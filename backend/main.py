"""
FOCUS App — FastAPI Main Entry Point
Personal Task Manager with Gen AI + RL + ML + Cloud-Ready
"""
import os
from datetime import date

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(__file__)
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, ".."))
load_dotenv(os.path.join(BASE_DIR, ".env"))

from database import Base, SessionLocal, engine
from models import RLState, Task, UserStats

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

# Import models before creating tables so SQLAlchemy registers their metadata.
Base.metadata.create_all(bind=engine)


# ── Seed demo tasks on first run ──
def seed_demo_data():
    db = SessionLocal()
    try:
        if db.query(Task).count() == 0:
            demo = [
                Task(id="demo-1", title="Finish project report", description="Complete the Q4 quarterly report and submit to manager", priority="high", category="work", due_date=date.today().isoformat(), tags=["report","Q4"], xp_reward=30),
                Task(id="demo-2", title="Morning workout", description="30 min cardio + 20 min weights", priority="medium", category="health", tags=["fitness"], xp_reward=20),
                Task(id="demo-3", title="Buy groceries", description="Milk, eggs, bread, fruits, vegetables", priority="low", category="shopping", tags=["groceries"], xp_reward=10),
                Task(id="demo-4", title='Read "Atomic Habits"', description="Chapter 5-7: The 3rd and 4th Laws", priority="low", category="study", tags=["reading"], xp_reward=10),
                Task(id="demo-5", title="Pay electricity bill", description="Due this month — online payment", priority="high", category="finance", tags=["bill"], xp_reward=30),
                Task(id="demo-6", title="Call dentist", description="Schedule 6-month checkup appointment", priority="medium", category="health", tags=[], xp_reward=20),
            ]
            for t in demo: db.add(t)
        if not db.query(UserStats).filter(UserStats.id == 1).first():
            db.add(UserStats(id=1, total_xp=120, level=2, streak_days=3))
        db.commit()
    finally:
        db.close()

seed_demo_data()

# ── App ────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="FOCUS — Task Manager API",
    description="Personal Task Management with Gen AI + Reinforcement Learning",
    version="2.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────
from routes.tasks     import router as tasks_router
from routes.ai_routes import router as ai_router
from routes.ml_routes import router as ml_router
from routes.rl_routes import router as rl_router

app.include_router(tasks_router, prefix="/api")
app.include_router(ai_router,    prefix="/api")
app.include_router(ml_router,    prefix="/api")
app.include_router(rl_router,    prefix="/api")

# ── Serve the frontend from the same origin as the API ────────────────────
@app.get("/", include_in_schema=False)
def frontend():
    return FileResponse(os.path.join(PROJECT_ROOT, "index.html"))


@app.get("/style.css", include_in_schema=False)
def frontend_styles():
    return FileResponse(os.path.join(PROJECT_ROOT, "style.css"))


@app.get("/app2.js", include_in_schema=False)
def frontend_script():
    return FileResponse(os.path.join(PROJECT_ROOT, "app2.js"))

@app.get("/health")
def health():
    return {"status": "ok", "app": "FOCUS Task Manager", "version": "2.0.0",
            "features": ["gen-ai", "reinforcement-learning", "advanced-ml", "cloud-ready", "gamification", "pomodoro"]}

@app.get("/api")
def api_info():
    return {
        "name": "FOCUS API",
        "endpoints": {
            "tasks":    "/api/tasks",
            "ai":       "/api/ai/suggest | /api/ai/categorize | /api/ai/describe | /api/ai/summary | /api/ai/risk",
            "ml":       "/api/ml/status | /api/ml/risk/{task_id}",
            "rl":       "/api/rl/recommend | /api/rl/feedback | /api/rl/stats",
            "stats":    "/api/tasks/stats/overview",
            "docs":     "/api/docs",
        }
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
