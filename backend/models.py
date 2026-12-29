"""
FOCUS App — SQLAlchemy Database Models
Tasks, User Stats, RL Agent State
"""
from sqlalchemy import Column, String, Boolean, Integer, Float, Text, DateTime, JSON
from sqlalchemy.sql import func
from database import Base
import uuid

def gen_id():
    return str(uuid.uuid4())[:12]

class Task(Base):
    __tablename__ = "tasks"
    id          = Column(String, primary_key=True, default=gen_id)
    title       = Column(String(120), nullable=False)
    description = Column(Text, default="")
    priority    = Column(String(10), default="medium")   # high / medium / low
    category    = Column(String(30), default="personal")
    due_date    = Column(String(10), default="")         # YYYY-MM-DD
    due_time    = Column(String(5),  default="")
    reminder    = Column(String(10), default="none")
    tags        = Column(JSON,       default=list)
    completed   = Column(Boolean,    default=False)
    xp_reward   = Column(Integer,    default=10)
    pomodoros   = Column(Integer,    default=0)          # completed pomodoros
    ai_generated= Column(Boolean,    default=False)
    rl_score    = Column(Float,      default=0.0)        # RL priority score
    created_at  = Column(DateTime,   server_default=func.now())
    completed_at= Column(DateTime,   nullable=True)

class UserStats(Base):
    __tablename__ = "user_stats"
    id           = Column(Integer, primary_key=True, default=1)
    total_xp     = Column(Integer, default=0)
    level        = Column(Integer, default=1)
    streak_days  = Column(Integer, default=0)
    last_active  = Column(String(10), default="")
    badges       = Column(JSON,  default=list)
    pomodoros_total = Column(Integer, default=0)
    tasks_completed = Column(Integer, default=0)

class RLState(Base):
    __tablename__ = "rl_state"
    id           = Column(Integer, primary_key=True, default=1)
    q_table      = Column(JSON, default=dict)      # Q-Table stored as JSON
    epsilon      = Column(Float, default=0.9)       # exploration rate
    total_steps  = Column(Integer, default=0)
    total_reward = Column(Float,   default=0.0)

class AILog(Base):
    __tablename__ = "ai_logs"
    id           = Column(Integer, primary_key=True, autoincrement=True)
    endpoint     = Column(String(50))
    prompt       = Column(Text)
    response     = Column(Text)
    tokens_used  = Column(Integer, default=0)
    created_at   = Column(DateTime, server_default=func.now())
