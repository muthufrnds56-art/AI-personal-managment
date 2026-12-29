"""
FOCUS App — Gemini AI Service
Smart task features powered by Google Gemini API
Falls back to intelligent mock responses if no API key is set.
"""
import os, json, re
from typing import List, Dict, Any
from datetime import date

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
_PLACEHOLDER_API_KEYS = {"your_gemini_api_key_here"}


def gemini_configured() -> bool:
    return bool(GEMINI_API_KEY) and GEMINI_API_KEY.lower() not in _PLACEHOLDER_API_KEYS


_gemini_model  = None
_gemini_status = "unverified" if gemini_configured() else "not_configured"

def _get_model():
    global _gemini_model, _gemini_status
    if _gemini_model is None and gemini_configured():
        try:
            import google.generativeai as genai
            genai.configure(api_key=GEMINI_API_KEY)
            _gemini_model = genai.GenerativeModel("gemini-1.5-flash")
        except Exception as e:
            _gemini_status = "unavailable"
            print(f"[AI] Gemini init error: {e}")
    return _gemini_model

def _call_gemini(prompt: str) -> str:
    global _gemini_status
    model = _get_model()
    if model:
        try:
            resp = model.generate_content(prompt)
            _gemini_status = "available"
            return resp.text.strip()
        except Exception as e:
            _gemini_status = "unavailable"
            print(f"[AI] Gemini call error: {e}")
    return None   # triggers mock fallback


def gemini_status() -> str:
    if not gemini_configured():
        return "not_configured"
    return _gemini_status

# ═══════════════════════════════════════════════════════════════
# 1. AI TASK SUGGESTIONS — Break a goal into sub-tasks
# ═══════════════════════════════════════════════════════════════
def suggest_subtasks(goal: str, category: str = "work") -> List[Dict]:
    prompt = f"""You are a productivity expert. Break this goal into 4-6 actionable sub-tasks.
Goal: "{goal}"  Category: {category}
Respond ONLY with a JSON array. Each item must have:
  "title" (string, max 60 chars),
  "priority" ("high"|"medium"|"low"),
  "estimated_minutes" (int),
  "category" ("{category}")
Example: [{{"title":"Research competitors","priority":"high","estimated_minutes":30,"category":"work"}}]"""

    raw = _call_gemini(prompt)
    if raw:
        try:
            match = re.search(r'\[.*?\]', raw, re.DOTALL)
            if match:
                return json.loads(match.group())
        except:
            pass

    # ── Mock fallback ──
    MOCK = {
        "work":     [("Define project scope",     "high",   45),
                     ("Research & gather data",    "high",   60),
                     ("Create outline/plan",       "medium", 30),
                     ("Draft first version",       "medium", 90),
                     ("Review and edit",           "low",    30),
                     ("Submit and follow up",      "low",    15)],
        "health":   [("Set fitness goal",          "high",   15),
                     ("Plan workout schedule",     "high",   20),
                     ("Buy necessary equipment",   "medium", 30),
                     ("Track daily progress",      "medium", 10),
                     ("Adjust routine weekly",     "low",    15)],
        "study":    [("Gather study materials",    "high",   20),
                     ("Create study schedule",     "high",   30),
                     ("Study core concepts",       "high",   60),
                     ("Practice with exercises",   "medium", 45),
                     ("Review weak areas",         "medium", 30),
                     ("Take mock test",            "low",    60)],
        "personal": [("Brainstorm ideas",          "medium", 20),
                     ("Create action plan",        "high",   25),
                     ("Execute step by step",      "high",   60),
                     ("Track milestones",          "medium", 15),
                     ("Review and improve",        "low",    20)],
        "finance":  [("Review current budget",     "high",   30),
                     ("List all expenses",         "high",   20),
                     ("Identify saving areas",     "medium", 25),
                     ("Set financial targets",     "medium", 20),
                     ("Automate payments",         "low",    15)],
    }
    items = MOCK.get(category, MOCK["personal"])
    return [{"title": t, "priority": p, "estimated_minutes": m, "category": category}
            for t, p, m in items]


# ═══════════════════════════════════════════════════════════════
# 2. SMART AUTO-CATEGORIZE — Detect category & priority from title
# ═══════════════════════════════════════════════════════════════
def auto_categorize(title: str, description: str = "") -> Dict:
    prompt = f"""Analyze this task and return category and priority.
Task: "{title}"
Description: "{description}"
Respond ONLY with JSON: {{"category":"work|personal|health|shopping|study|finance","priority":"high|medium|low","reason":"brief reason"}}"""

    raw = _call_gemini(prompt)
    if raw:
        try:
            match = re.search(r'\{.*?\}', raw, re.DOTALL)
            if match:
                return json.loads(match.group())
        except:
            pass

    # ── Rule-based mock fallback ──
    text = (title + " " + description).lower()
    if any(w in text for w in ["meet","report","project","client","deadline","office","boss","email","present"]):
        cat, pri = "work", "high"
    elif any(w in text for w in ["gym","workout","run","exercise","doctor","medicine","health","diet","sleep"]):
        cat, pri = "health", "medium"
    elif any(w in text for w in ["buy","shop","grocery","order","purchase","amazon"]):
        cat, pri = "shopping", "low"
    elif any(w in text for w in ["study","learn","course","exam","book","read","class","lecture"]):
        cat, pri = "study", "medium"
    elif any(w in text for w in ["bill","pay","bank","invest","budget","tax","money","finance"]):
        cat, pri = "finance", "high"
    else:
        cat, pri = "personal", "medium"

    if any(w in text for w in ["urgent","asap","today","immediately","critical","emergency"]):
        pri = "high"
    elif any(w in text for w in ["sometime","maybe","eventually","whenever","low priority"]):
        pri = "low"

    return {"category": cat, "priority": pri, "reason": "Detected from keywords in task title"}


# ═══════════════════════════════════════════════════════════════
# 3. AI DESCRIPTION WRITER — Expand short title into rich description
# ═══════════════════════════════════════════════════════════════
def generate_description(title: str, category: str) -> str:
    prompt = f"""Write a helpful task description (2-3 sentences, max 150 words) for:
Task: "{title}"  Category: {category}
Be specific, actionable, and practical. No bullet points. Plain text only."""

    raw = _call_gemini(prompt)
    if raw:
        return raw[:300]

    # ── Mock descriptions ──
    mocks = {
        "work":     f"Complete '{title}' by gathering all required information and collaborating with relevant team members. Set a clear timeline, track progress daily, and ensure the deliverable meets quality standards before submission.",
        "health":   f"Focus on '{title}' as part of your wellness routine. Consistency is key — aim to complete this at the same time each day and monitor how it makes you feel over the week.",
        "study":    f"Dedicate focused time to '{title}'. Review your notes, practice key concepts, and use active recall techniques. Test your understanding with practice problems or by teaching the concept to someone else.",
        "shopping": f"Purchase items needed for '{title}'. Check for the best prices online and in-store before buying. Make sure to compare quality and reviews to get the best value for money.",
        "finance":  f"Handle '{title}' promptly to stay on top of your finances. Review all relevant statements, keep receipts for records, and ensure everything is properly documented for future reference.",
        "personal": f"Make time to work on '{title}' as it contributes to your personal growth and well-being. Break it into small steps, celebrate small wins, and stay consistent with your efforts.",
    }
    return mocks.get(category, mocks["personal"])


# ═══════════════════════════════════════════════════════════════
# 4. DAILY AI SUMMARY — Personalized productivity briefing
# ═══════════════════════════════════════════════════════════════
def generate_daily_summary(tasks: List[Dict], stats: Dict) -> Dict:
    today = date.today().strftime("%A, %B %d")
    pending   = [t for t in tasks if not t.get("completed")]
    completed = [t for t in tasks if t.get("completed")]
    high_pri  = [t for t in pending if t.get("priority") == "high"]

    task_summary = "\n".join([f"- {t['title']} ({t.get('priority','medium')} priority)" for t in pending[:8]])

    prompt = f"""You are a friendly productivity coach. Write a motivating daily summary for {today}.
User Stats: Level {stats.get('level',1)}, {stats.get('total_xp',0)} XP, {stats.get('streak_days',0)} day streak, {stats.get('tasks_completed',0)} tasks completed total.
Today: {len(completed)} tasks done, {len(pending)} pending, {len(high_pri)} urgent.
Pending tasks:
{task_summary}

Write: 1) A warm greeting with today's date, 2) Quick wins to celebrate, 3) Top 3 priorities for today, 4) One motivational tip. Keep it under 150 words, friendly, and energetic. Use emojis."""

    raw = _call_gemini(prompt)
    if raw:
        return {"summary": raw, "ai_powered": True}

    # ── Mock summary ──
    urgent_titles = ", ".join([t["title"] for t in high_pri[:2]]) or "none"
    summary = f"""🌅 Good morning! Happy {today}!

{"🎉 Great job completing " + str(len(completed)) + " tasks already!" if completed else "Let's make today amazing!"}

🎯 **Top priorities today:**
{"".join(["• " + t["title"] + "\n" for t in pending[:3]]) or "• All caught up!"}

💡 **Tip:** Tackle your hardest task first thing in the morning when your energy is highest.

You're at Level {stats.get('level',1)} with {stats.get('total_xp',0)} XP — keep the momentum! 🔥"""

    return {"summary": summary.strip(), "ai_powered": False}


# ═══════════════════════════════════════════════════════════════
# 5. OVERDUE RISK PREDICTOR — Predict task completion probability
# ═══════════════════════════════════════════════════════════════
def predict_risk(task: Dict, user_history: Dict) -> Dict:
    prompt = f"""Analyze this task and predict completion risk.
Task: "{task.get('title')}", Priority: {task.get('priority')}, Due: {task.get('due_date') or 'no date'}, Category: {task.get('category')}.
User history: {user_history.get('completion_rate',70)}% completion rate, {user_history.get('avg_delay',0)} days avg delay.
Respond ONLY with JSON: {{"risk":"low|medium|high","probability":0-100,"reason":"string","tip":"actionable tip"}}"""

    raw = _call_gemini(prompt)
    if raw:
        try:
            match = re.search(r'\{.*?\}', raw, re.DOTALL)
            if match:
                return json.loads(match.group())
        except:
            pass

    from ml_service import predict_completion_risk

    return predict_completion_risk(task, user_history)
