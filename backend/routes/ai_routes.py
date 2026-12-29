"""
FOCUS App — AI Routes (Gemini)
All 5 AI-powered endpoints
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional, List
from sqlalchemy.orm import Session
from database import get_db
from models import Task, UserStats, AILog
import ai_service

router = APIRouter(prefix="/ai", tags=["ai"])

class SuggestRequest(BaseModel):
    goal:     str
    category: Optional[str] = "work"

class CategorizeRequest(BaseModel):
    title:       str
    description: Optional[str] = ""

class DescribeRequest(BaseModel):
    title:    str
    category: Optional[str] = "personal"

class RiskRequest(BaseModel):
    task_id: str

def _log(db: Session, endpoint: str, prompt: str, response: str):
    log = AILog(endpoint=endpoint, prompt=prompt[:500], response=response[:1000])
    db.add(log); db.commit()

# ── 1. Task Suggestions ────────────────────────────────────────────────────
@router.post("/suggest")
def ai_suggest(req: SuggestRequest, db: Session = Depends(get_db)):
    subtasks = ai_service.suggest_subtasks(req.goal, req.category)
    _log(db, "suggest", req.goal, str(subtasks))
    return {"goal": req.goal, "subtasks": subtasks, "count": len(subtasks)}

# ── 2. Auto-Categorize ─────────────────────────────────────────────────────
@router.post("/categorize")
def ai_categorize(req: CategorizeRequest, db: Session = Depends(get_db)):
    result = ai_service.auto_categorize(req.title, req.description)
    _log(db, "categorize", req.title, str(result))
    return result

# ── 3. AI Description Writer ───────────────────────────────────────────────
@router.post("/describe")
def ai_describe(req: DescribeRequest, db: Session = Depends(get_db)):
    desc = ai_service.generate_description(req.title, req.category)
    _log(db, "describe", req.title, desc)
    return {"description": desc}

# ── 4. Daily AI Summary ────────────────────────────────────────────────────
@router.get("/summary")
def ai_summary(db: Session = Depends(get_db)):
    tasks = db.query(Task).all()
    stats = db.query(UserStats).filter(UserStats.id == 1).first()
    stats_dict = {
        "level":           getattr(stats, "level", 1),
        "total_xp":        getattr(stats, "total_xp", 0),
        "streak_days":     getattr(stats, "streak_days", 0),
        "tasks_completed": getattr(stats, "tasks_completed", 0),
    } if stats else {}
    tasks_list = [{"title": t.title, "priority": t.priority, "category": t.category,
                   "due_date": t.due_date, "completed": t.completed} for t in tasks]
    result = ai_service.generate_daily_summary(tasks_list, stats_dict)
    _log(db, "summary", "daily_summary", result.get("summary",""))
    return result

# ── 5. Risk Predictor ──────────────────────────────────────────────────────
@router.post("/risk")
def ai_risk(req: RiskRequest, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == req.task_id).first()
    if not task:
        return {"risk": "unknown", "probability": 50, "reason": "Task not found", "tip": ""}
    tasks = db.query(Task).all()
    total = len(tasks)
    done  = sum(1 for t in tasks if t.completed)
    history = {
        "completion_rate": round(done/total*100) if total else 70,
        "avg_delay": 0,
    }
    task_dict = {"title": task.title, "priority": task.priority,
                 "due_date": task.due_date, "category": task.category}
    result = ai_service.predict_risk(task_dict, history)
    _log(db, "risk", task.title, str(result))
    return result

# ── AI Stats ───────────────────────────────────────────────────────────────
@router.get("/stats")
def ai_stats(db: Session = Depends(get_db)):
    logs = db.query(AILog).all()
    by_endpoint = {}
    for l in logs:
        by_endpoint[l.endpoint] = by_endpoint.get(l.endpoint, 0) + 1
    status = ai_service.gemini_status()
    powered = status == "available"
    return {
        "ai_powered": powered,
        "ai_configured": ai_service.gemini_configured(),
        "ai_status": status,
        "mode": "Gemini AI" if powered else "Smart Mock",
        "total_calls": len(logs),
        "by_endpoint": by_endpoint,
    }
