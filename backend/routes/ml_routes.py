"""Machine-learning endpoints for model status and task risk predictions."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from ml_service import model_status, predict_completion_risk
from models import Task

router = APIRouter(prefix="/ml", tags=["machine-learning"])


@router.get("/status")
def get_model_status():
    return model_status()


@router.get("/risk/{task_id}")
def get_task_risk(task_id: str, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    all_tasks = db.query(Task).all()
    total = len(all_tasks)
    completed = sum(1 for item in all_tasks if item.completed)
    history = {
        "completion_rate": round(completed / total * 100) if total else 70,
        "pending_tasks": total - completed,
    }
    task_data = {
        "title": task.title,
        "description": task.description,
        "priority": task.priority,
        "category": task.category,
        "due_date": task.due_date,
    }
    return predict_completion_risk(task_data, history)
