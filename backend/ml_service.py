"""Random-forest task completion risk model for the FOCUS demo."""
from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.ensemble import RandomForestClassifier

from rl_agent import days_until_due

MODEL_NAME = "Random Forest"
MODEL_VERSION = "1.0"
TRAINING_SAMPLES = 2400
FEATURE_NAMES = [
    "priority",
    "category",
    "days_until_due",
    "completion_rate",
    "pending_tasks",
    "description_length",
    "has_due_date",
]

_PRIORITY_VALUES = {"low": 0, "medium": 1, "high": 2}
_CATEGORY_VALUES = {
    "work": 0,
    "personal": 1,
    "health": 2,
    "shopping": 3,
    "study": 4,
    "finance": 5,
}


def _training_data() -> tuple[np.ndarray, np.ndarray]:
    """Create reproducible labeled examples so the demo works without user history."""
    rng = np.random.default_rng(42)
    priority = rng.integers(0, 3, TRAINING_SAMPLES)
    category = rng.integers(0, 6, TRAINING_SAMPLES)
    days = rng.integers(-7, 31, TRAINING_SAMPLES)
    completion_rate = rng.uniform(20, 100, TRAINING_SAMPLES)
    pending_tasks = rng.integers(0, 21, TRAINING_SAMPLES)
    description_length = rng.integers(0, 301, TRAINING_SAMPLES)
    has_due_date = rng.integers(0, 2, TRAINING_SAMPLES)

    overdue_days = np.maximum(-days, 0)
    due_soon = (days <= 1).astype(float)
    category_effect = np.array([0.08, 0.0, 0.05, -0.05, -0.02, 0.15])[category]
    log_odds = (
        -1.7
        + 0.38 * overdue_days
        + 0.75 * due_soon
        + 0.07 * pending_tasks
        + 0.035 * (75 - completion_rate)
        + 0.25 * (description_length / 100)
        - 0.2 * priority
        - 0.5 * (1 - has_due_date)
        + category_effect
    )
    probabilities = 1 / (1 + np.exp(-log_odds))
    missed = rng.binomial(1, probabilities)

    features = np.column_stack(
        [
            priority,
            category,
            days,
            completion_rate,
            pending_tasks,
            description_length,
            has_due_date,
        ]
    )
    return features, missed


_FEATURES, _LABELS = _training_data()
_MODEL = RandomForestClassifier(
    n_estimators=120,
    max_depth=10,
    min_samples_leaf=4,
    class_weight="balanced_subsample",
    random_state=42,
    n_jobs=1,
)
_MODEL.fit(_FEATURES, _LABELS)


def _feature_vector(task: dict[str, Any], user_history: dict[str, Any]) -> np.ndarray:
    due_date = task.get("due_date") or ""
    completion_rate = float(user_history.get("completion_rate", 70))
    pending_tasks = int(user_history.get("pending_tasks", 0))
    description = str(task.get("description") or "")

    return np.array(
        [
            _PRIORITY_VALUES.get(str(task.get("priority", "medium")), 1),
            _CATEGORY_VALUES.get(str(task.get("category", "personal")), 1),
            days_until_due(due_date),
            np.clip(completion_rate, 0, 100),
            max(pending_tasks, 0),
            min(len(description), 300),
            int(bool(due_date)),
        ],
        dtype=float,
    ).reshape(1, -1)


def predict_completion_risk(
    task: dict[str, Any], user_history: dict[str, Any]
) -> dict[str, Any]:
    """Estimate the chance a task will be missed using the trained classifier."""
    features = _feature_vector(task, user_history)
    missed_probability = float(_MODEL.predict_proba(features)[0][1])
    probability = round(missed_probability * 100)

    if probability >= 65:
        risk = "high"
        tip = "Reduce the task to one small next step and start it now."
    elif probability >= 35:
        risk = "medium"
        tip = "Schedule a focused work block before the due date."
    else:
        risk = "low"
        tip = "Keep this task on your plan and review it at your next check-in."

    days = int(features[0, 2])
    reason = (
        "The task is overdue."
        if days < 0
        else "The due date is close."
        if days <= 1
        else "Estimate uses priority, due date, workload, and completion history."
    )
    return {
        "risk": risk,
        "probability": probability,
        "reason": reason,
        "tip": tip,
        "model": MODEL_NAME,
        "model_version": MODEL_VERSION,
        "source": "random_forest",
    }


def model_status() -> dict[str, Any]:
    """Describe the active model without exposing training data or user content."""
    return {
        "available": True,
        "model": MODEL_NAME,
        "version": MODEL_VERSION,
        "training_samples": TRAINING_SAMPLES,
        "training_data": "reproducible synthetic demo examples",
        "features": FEATURE_NAMES,
    }
