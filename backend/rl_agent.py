"""
FOCUS App — Reinforcement Learning Agent
Q-Learning based Task Prioritization & Smart Recommendations
The agent learns which tasks to recommend based on user completion behavior.

State  : (priority, category, time_of_day, days_until_due, overdue_flag)
Actions: recommend / skip
Reward : +10 for completing recommended task, -5 for ignoring, +20 for on-time, -10 for overdue
"""
import numpy as np
import json
from datetime import datetime, date
from typing import List, Dict, Any

# ── State Encoding ──────────────────────────────────────────────────────────
PRIORITY_MAP  = {"high": 2, "medium": 1, "low": 0}
CATEGORY_MAP  = {"work": 0, "personal": 1, "health": 2, "shopping": 3, "study": 4, "finance": 5}
TIME_BUCKETS  = ["morning", "afternoon", "evening", "night"]   # 0-3

def get_time_bucket() -> int:
    h = datetime.now().hour
    if h < 12:  return 0   # morning
    if h < 17:  return 1   # afternoon
    if h < 21:  return 2   # evening
    return 3                # night

def days_until_due(due_date_str: str) -> int:
    if not due_date_str:
        return 7  # no due date → treat as 1 week away
    try:
        due = date.fromisoformat(due_date_str)
        delta = (due - date.today()).days
        return max(-5, min(delta, 14))   # clamp to [-5, 14]
    except:
        return 7

def encode_state(task: Dict) -> str:
    """Encode a task into a discrete state string for Q-table lookup."""
    p   = PRIORITY_MAP.get(task.get("priority", "medium"), 1)
    c   = CATEGORY_MAP.get(task.get("category", "personal"), 1)
    t   = get_time_bucket()
    d   = days_until_due(task.get("due_date", ""))
    # Bucket days: overdue(<0)=0, today=1, tomorrow=2, this_week=3, later=4
    if d < 0:   db = 0
    elif d == 0: db = 1
    elif d == 1: db = 2
    elif d <= 7: db = 3
    else:        db = 4
    return f"{p}_{c}_{t}_{db}"

# ── Q-Learning Agent ────────────────────────────────────────────────────────
class RLTaskAgent:
    """
    ε-greedy Q-Learning agent for task recommendation.
    Actions: 0 = skip/defer, 1 = recommend now
    """
    ACTIONS     = [0, 1]
    ALPHA       = 0.15    # learning rate
    GAMMA       = 0.90    # discount factor
    EPS_MIN     = 0.10    # minimum exploration
    EPS_DECAY   = 0.995   # decay per step

    def __init__(self, q_table: Dict = None, epsilon: float = 0.9):
        self.q_table = q_table or {}
        self.epsilon = max(epsilon, self.EPS_MIN)

    # ── Core Q-Learning ──
    def _get_q(self, state: str, action: int) -> float:
        return self.q_table.get(f"{state}_{action}", 0.0)

    def _set_q(self, state: str, action: int, value: float):
        self.q_table[f"{state}_{action}"] = round(value, 4)

    def choose_action(self, state: str) -> int:
        """ε-greedy action selection."""
        if np.random.random() < self.epsilon:
            return np.random.choice(self.ACTIONS)       # explore
        q0 = self._get_q(state, 0)
        q1 = self._get_q(state, 1)
        return 1 if q1 >= q0 else 0                     # exploit

    def learn(self, state: str, action: int, reward: float, next_state: str):
        """Q-value update (Bellman equation)."""
        q_current  = self._get_q(state, action)
        q_next_max = max(self._get_q(next_state, a) for a in self.ACTIONS)
        q_new = q_current + self.ALPHA * (reward + self.GAMMA * q_next_max - q_current)
        self._set_q(state, action, q_new)
        self.epsilon = max(self.epsilon * self.EPS_DECAY, self.EPS_MIN)

    # ── Reward shaping ──
    @staticmethod
    def compute_reward(task: Dict, completed: bool, was_recommended: bool) -> float:
        reward = 0.0
        d = days_until_due(task.get("due_date", ""))
        p = task.get("priority", "medium")

        if completed:
            base = {"high": 20, "medium": 10, "low": 5}[p]
            reward += base
            if d >= 0:    reward += 10   # on-time bonus
            if d < 0:     reward -= 5    # was already overdue
            if was_recommended: reward += 5   # followed recommendation
        else:
            if was_recommended: reward -= 5   # ignored recommendation
            if d < 0:     reward -= 10        # overdue and not done

        return reward

    # ── Rank tasks ──
    def rank_tasks(self, tasks: List[Dict]) -> List[Dict]:
        """Score every pending task and return sorted by RL score (desc)."""
        scored = []
        for task in tasks:
            if task.get("completed"):
                continue
            state  = encode_state(task)
            q_val  = self._get_q(state, 1)   # Q-value of "recommend"
            # Blend Q-value with heuristics for cold-start
            p_bonus = {"high": 30, "medium": 15, "low": 0}[task.get("priority","medium")]
            d       = days_until_due(task.get("due_date",""))
            d_bonus = max(0, (7 - d) * 3)    # closer = higher bonus
            score   = q_val * 10 + p_bonus + d_bonus
            scored.append({**task, "rl_score": round(score, 2), "rl_state": state})
        scored.sort(key=lambda x: x["rl_score"], reverse=True)
        return scored

    # ── Serialization ──
    def to_dict(self) -> Dict:
        return {"q_table": self.q_table, "epsilon": self.epsilon}

    @classmethod
    def from_dict(cls, data: Dict) -> "RLTaskAgent":
        return cls(q_table=data.get("q_table", {}), epsilon=data.get("epsilon", 0.9))

    def stats(self) -> Dict:
        total_states  = len(set(k.rsplit("_",1)[0] for k in self.q_table))
        avg_q_recommend = (
            np.mean([v for k, v in self.q_table.items() if k.endswith("_1")]) if self.q_table else 0.0
        )
        return {
            "states_explored"   : total_states,
            "epsilon"           : round(self.epsilon, 4),
            "avg_recommend_q"   : round(float(avg_q_recommend), 4),
            "total_q_entries"   : len(self.q_table),
        }
