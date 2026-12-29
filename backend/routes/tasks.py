"""
FOCUS App — Task CRUD Routes
Full task management API with XP, gamification, and RL score tracking
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date
from database import get_db
from models import Task, UserStats, RLState
from rl_agent import RLTaskAgent, encode_state

router = APIRouter(prefix="/tasks", tags=["tasks"])

# ── Pydantic Schemas ───────────────────────────────────────────────────────
class TaskCreate(BaseModel):
    title:        str
    description:  Optional[str] = ""
    priority:     Optional[str] = "medium"
    category:     Optional[str] = "personal"
    due_date:     Optional[str] = ""
    due_time:     Optional[str] = ""
    reminder:     Optional[str] = "none"
    tags:         Optional[List[str]] = []
    ai_generated: Optional[bool] = False

class TaskUpdate(BaseModel):
    title:        Optional[str] = None
    description:  Optional[str] = None
    priority:     Optional[str] = None
    category:     Optional[str] = None
    due_date:     Optional[str] = None
    due_time:     Optional[str] = None
    reminder:     Optional[str] = None
    tags:         Optional[List[str]] = None
    completed:    Optional[bool] = None

# ── XP & Leveling ─────────────────────────────────────────────────────────
XP_TABLE    = {"high": 30, "medium": 20, "low": 10}
LEVEL_XP    = [0, 100, 250, 500, 850, 1300, 1900, 2700, 3700, 5000, 7000]

def xp_for_level(xp: int) -> int:
    for lvl, threshold in enumerate(LEVEL_XP):
        if xp < threshold:
            return max(lvl - 1, 1)
    return len(LEVEL_XP)

def get_or_create_stats(db: Session) -> UserStats:
    stats = db.query(UserStats).filter(UserStats.id == 1).first()
    if not stats:
        stats = UserStats(id=1)
        db.add(stats); db.commit(); db.refresh(stats)
    return stats

def get_or_create_rl(db: Session) -> RLState:
    rl = db.query(RLState).filter(RLState.id == 1).first()
    if not rl:
        rl = RLState(id=1)
        db.add(rl); db.commit(); db.refresh(rl)
    return rl

def task_to_dict(t: Task) -> dict:
    return {
        "id": t.id, "title": t.title, "description": t.description,
        "priority": t.priority, "category": t.category,
        "due_date": t.due_date, "due_time": t.due_time,
        "reminder": t.reminder, "tags": t.tags or [],
        "completed": t.completed, "xp_reward": t.xp_reward,
        "pomodoros": t.pomodoros, "ai_generated": t.ai_generated,
        "rl_score": t.rl_score,
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
    }

# ── Endpoints ──────────────────────────────────────────────────────────────
@router.get("/")
def get_tasks(db: Session = Depends(get_db)):
    tasks = db.query(Task).order_by(Task.created_at.desc()).all()
    return [task_to_dict(t) for t in tasks]

@router.post("/")
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    xp = XP_TABLE.get(payload.priority, 20)
    task = Task(
        title=payload.title,
        description=payload.description,
        priority=payload.priority,
        category=payload.category,
        due_date=payload.due_date,
        due_time=payload.due_time,
        reminder=payload.reminder,
        tags=payload.tags,
        xp_reward=xp,
        ai_generated=payload.ai_generated,
    )
    db.add(task); db.commit(); db.refresh(task)
    return task_to_dict(task)

@router.put("/{task_id}")
def update_task(task_id: str, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    was_completed = task.completed
    data = payload.dict(exclude_none=True)

    for field, value in data.items():
        setattr(task, field, value)

    # Handle completion — award XP & update stats
    if data.get("completed") and not was_completed:
        task.completed_at = datetime.utcnow()
        stats = get_or_create_stats(db)
        stats.total_xp       += task.xp_reward
        stats.level           = xp_for_level(stats.total_xp)
        stats.tasks_completed += 1

        # RL feedback — learn from completion
        rl_state = get_or_create_rl(db)
        agent = RLTaskAgent.from_dict({"q_table": rl_state.q_table or {}, "epsilon": rl_state.epsilon})
        t_dict = task_to_dict(task)
        state  = encode_state(t_dict)
        reward = 15 + (10 if task.priority == "high" else 5)
        agent.learn(state, 1, reward, state)
        rl_state.q_table     = agent.q_table
        rl_state.epsilon      = agent.epsilon
        rl_state.total_steps += 1
        rl_state.total_reward += reward
        db.commit()

    elif data.get("completed") is False and was_completed:
        # Un-complete: revoke XP
        task.completed_at = None
        stats = get_or_create_stats(db)
        stats.total_xp       = max(0, stats.total_xp - task.xp_reward)
        stats.level           = xp_for_level(stats.total_xp)
        stats.tasks_completed = max(0, stats.tasks_completed - 1)

    db.commit(); db.refresh(task)
    return task_to_dict(task)

@router.delete("/{task_id}")
def delete_task(task_id: str, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(task); db.commit()
    return {"deleted": True, "id": task_id}

@router.post("/{task_id}/pomodoro")
def log_pomodoro(task_id: str, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task.pomodoros += 1
    task.xp_reward += 5   # bonus XP per pomodoro
    stats = get_or_create_stats(db)
    stats.pomodoros_total += 1
    stats.total_xp += 5
    db.commit()
    return {"pomodoros": task.pomodoros, "bonus_xp": 5}

@router.get("/stats/overview")
def get_stats(db: Session = Depends(get_db)):
    tasks     = db.query(Task).all()
    stats     = get_or_create_stats(db)
    total     = len(tasks)
    done      = sum(1 for t in tasks if t.completed)
    high      = sum(1 for t in tasks if t.priority == "high" and not t.completed)
    today_str = date.today().isoformat()
    today_due = sum(1 for t in tasks if t.due_date == today_str and not t.completed)
    cats      = {}
    for t in tasks:
        cats[t.category] = cats.get(t.category, 0) + 1

    return {
        "total": total, "completed": done, "pending": total - done,
        "high_priority": high, "due_today": today_due,
        "completion_rate": round(done/total*100, 1) if total else 0,
        "categories": cats,
        "xp": stats.total_xp, "level": stats.level,
        "streak": stats.streak_days, "badges": stats.badges or [],
        "tasks_completed_all": stats.tasks_completed,
        "pomodoros_total": stats.pomodoros_total,
    }
