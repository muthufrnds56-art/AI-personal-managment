"""
FOCUS App — Reinforcement Learning Routes
Q-Learning agent endpoints: recommendations, feedback, stats
"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from database import get_db
from models import Task, RLState
from rl_agent import RLTaskAgent, encode_state, RLTaskAgent

router = APIRouter(prefix="/rl", tags=["reinforcement-learning"])

def get_or_create_rl(db: Session) -> RLState:
    rl = db.query(RLState).filter(RLState.id == 1).first()
    if not rl:
        rl = RLState(id=1)
        db.add(rl); db.commit(); db.refresh(rl)
    return rl

def task_to_dict(t: Task) -> dict:
    return {
        "id": t.id, "title": t.title, "priority": t.priority,
        "category": t.category, "due_date": t.due_date,
        "completed": t.completed, "rl_score": t.rl_score,
    }

# ── 1. Get Smart Recommendations ──────────────────────────────────────────
@router.get("/recommend")
def recommend_tasks(limit: int = 5, db: Session = Depends(get_db)):
    """RL agent picks the best tasks to work on right now."""
    rl_state = get_or_create_rl(db)
    agent    = RLTaskAgent.from_dict({"q_table": rl_state.q_table or {}, "epsilon": rl_state.epsilon})

    pending = db.query(Task).filter(Task.completed == False).all()
    if not pending:
        return {"recommendations": [], "message": "No pending tasks!"}

    tasks_dicts = [task_to_dict(t) for t in pending]
    ranked      = agent.rank_tasks(tasks_dicts)

    # Update RL scores in DB
    for rd in ranked:
        t = db.query(Task).filter(Task.id == rd["id"]).first()
        if t:
            t.rl_score = rd["rl_score"]
    db.commit()

    return {
        "recommendations": ranked[:limit],
        "agent_stats":     agent.stats(),
        "message": f"Showing top {min(limit, len(ranked))} tasks recommended by the RL agent"
    }

# ── 2. Send Feedback (Reward) to Agent ───────────────────────────────────
class FeedbackRequest(BaseModel):
    task_id:         str
    completed:       bool
    was_recommended: Optional[bool] = False

@router.post("/feedback")
def send_feedback(req: FeedbackRequest, db: Session = Depends(get_db)):
    """Let the RL agent learn from user actions."""
    task = db.query(Task).filter(Task.id == req.task_id).first()
    if not task:
        return {"error": "Task not found"}

    rl_state = get_or_create_rl(db)
    agent    = RLTaskAgent.from_dict({"q_table": rl_state.q_table or {}, "epsilon": rl_state.epsilon})

    task_dict  = task_to_dict(task)
    state      = encode_state(task_dict)
    action     = 1 if req.was_recommended else 0
    reward     = RLTaskAgent.compute_reward(task_dict, req.completed, req.was_recommended)

    agent.learn(state, action, reward, state)

    rl_state.q_table      = agent.q_table
    rl_state.epsilon      = agent.epsilon
    rl_state.total_steps += 1
    rl_state.total_reward += reward
    db.commit()

    return {
        "reward":      reward,
        "state":       state,
        "new_epsilon": round(agent.epsilon, 4),
        "message":     f"Agent learned with reward={reward:.1f}, ε={agent.epsilon:.3f}"
    }

# ── 3. RL Agent Statistics ────────────────────────────────────────────────
@router.get("/stats")
def rl_stats(db: Session = Depends(get_db)):
    rl_state = get_or_create_rl(db)
    agent    = RLTaskAgent.from_dict({"q_table": rl_state.q_table or {}, "epsilon": rl_state.epsilon})
    return {
        "agent_stats":    agent.stats(),
        "total_steps":    rl_state.total_steps,
        "total_reward":   round(rl_state.total_reward, 2),
        "avg_reward":     round(rl_state.total_reward / max(rl_state.total_steps, 1), 2),
        "learning_stage": "Exploring" if agent.epsilon > 0.5 else "Exploiting (learned!)",
    }

# ── 4. Reset Agent ────────────────────────────────────────────────────────
@router.post("/reset")
def reset_agent(db: Session = Depends(get_db)):
    rl_state = get_or_create_rl(db)
    rl_state.q_table      = {}
    rl_state.epsilon      = 0.9
    rl_state.total_steps  = 0
    rl_state.total_reward = 0.0
    db.commit()
    return {"message": "RL agent reset. Starting fresh learning!"}
