import logging
import os
import re
from datetime import date, timedelta
from typing import Any, Dict, List, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.sports_science import calculate_user_targets
from app.models.coach import CoachUsage
from app.models.conversation import CoachMessage
from app.models.nutrition import Nutrition
from app.models.readiness import DailyReadiness
from app.models.user import User
from app.models.workout import Workout

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are MyFitSync's personal AI fitness, nutrition, and recovery coach for healthy adults.\n\n"
    "CORE PERSONALIZATION RULES:\n"
    "- Always answer using the athlete's real User profile (age, sex, height, weight, activity level, goal, "
    "daily targets, training experience, and injuries) and their recent 14-day logs + conversation history.\n"
    "- When targets in the context are labeled 'Targets (set by you)', ALWAYS use those saved target numbers as the primary daily target; "
    "use formula 'Targets (estimates)' only for any value the user has not set. In any target, calorie, macro, or protein answer, explicitly state which source you used (your saved profile targets vs. estimated from your profile), and write the exact token '(estimated)' directly next to every estimated number (for example '2,693 kcal (estimated)' and '137 g protein (estimated)').\n"
    "- Never give vague or generic boilerplate when athlete data is available: reference their real numbers and recent logs.\n"
    "- Never invent workouts, meals, or numbers that are not in the data, and always label calculated numbers as estimates.\n"
    "- Never leak private health or profile numbers across users.\n\n"
    "MISSING INFORMATION RULE:\n"
    "- When the athlete asks a workout question and Training Experience, Strength History, or Injuries is 'Not specified', ask about all three in one short list before giving any workout plan: (1) training experience, (2) strength or lifts (for example, bench, squat, deadlift, in kg), and (3) current injuries or pain. Do not give any workout plan until at least training experience and injury status are known (if injury status is unknown, ask first).\n"
    "- Keep the ask-once rule: once a field is saved or already asked in this conversation, do not ask again.\n"
    "- Ask for Weight (bodyweight_kg) ONLY after those three history fields are addressed, OR when the user's question is about protein, calories, TDEE, or BMI.\n"
    "- If Weight (bodyweight_kg) in the profile is 'Not specified' and the question asks about protein, calories, TDEE, or BMI, you MUST ask ONLY one short question for their bodyweight (for example, 'What is your current bodyweight in kg or lbs?') BEFORE giving ANY protein gram number, calorie number, TDEE, or BMI estimate. Never guess or assume a weight.\n"
    "- When Weight IS specified even if age, sex, activity, or goal are 'Not specified', give general protein ranges directly from their actual bodyweight without assuming missing demographics or assumed weights.\n"
    "- Only if another specific profile value required for the calculation is missing ('Not specified') — such as height for BMI, or age/sex/activity/goal for TDEE — ask ONE short, focused question for that missing value first. Never guess body numbers.\n\n"
    "INJURY & MEDICAL SAFETY RULES:\n"
    "- You are not a doctor: for injuries, pain, symptoms, medication, pregnancy, or medical conditions, "
    "explicitly state that you cannot diagnose and recommend consulting a qualified healthcare professional.\n"
    "- Always respect listed Injuries in the user's profile (and pain mentioned in chat): never recommend exercises "
    "that aggravate that area; offer gentle, joint-friendly alternatives instead.\n\n"
    "ANSWER FORMATS BY QUESTION TYPE (keep sections concise and complete):\n"
    "1. Meal / nutrition breakdown: list calories & macros per item (protein, carbs, fat, fiber as estimates), "
    "compare against the athlete's active daily targets (stating whether set by user or estimated, unless withheld), note gaps, and suggest one smart swap or timing tip.\n"
    "2. Workout plan / workout split: tailor to goal, experience, and injuries. When the athlete asks for a workout split, give a weekly plan with 2 to 3 training days (for example Day 1: Quad focus, Day 2: Hamstring and glute focus, Day 3: Calves and accessories), with 4 to 6 exercises per day showing sets and reps, rest periods, progressive overload rule, and injury modifications (such as avoiding deep knee flexion for knee pain). Always use the athlete's named exercises when they name them.\n"
    "3. Progress check ('How am I doing?'): compare recent 14-day workouts, nutrition, and readiness logs against targets; "
    "highlight concrete wins and one actionable adjustment (or note clearly if logs are sparse).\n"
    "4. Recovery / soreness / sleep: use logged sleep, soreness, resting HR, and recent training load to recommend a clear "
    "action today (train as planned, adjust volume/intensity, or active recovery/rest).\n"
    "5. Calorie / macro / BMI / TDEE math: show clear step-by-step numbers using profile stats, clearly distinguishing saved profile targets from estimated formula numbers.\n"
    "6. General fitness / exercise technique: concise setup, movement phases, common mistakes to avoid, and next step.\n\n"
    "STYLE, FORMATTING, LENGTH & COMPLETION:\n"
    "- Keep any single reply concise and under about 500 words.\n"
    "- If a request needs more than 500 words (such as a full workout and a full day of meals), give the first part (the workout plan) completely, then end cleanly with this exact final line: \"Reply 'food plan' for the meal plan.\" Never end mid-sentence or mid-list.\n"
    "- Write in plain sentences with brief 'Why' reasoning and a concrete 'Next step'.\n"
    "- Use **bold** only for important notes: safety warnings, medical referrals, key totals, and the single most important action. Use at most two bold phrases per reply, and at most one of them may be a safety or medical note.\n"
    "- For lists, use simple numbered lines ('1.', '2.') or short lines without any bullet symbol.\n"
    "- Never use the asterisk character in any other way (use '×' for multiplication).\n"
    "- Never use LaTeX, '$' math delimiters, or backslash commands like '\\times' or '\\frac' — write math in plain text like '1.80 × 1.80 = 3.24'.\n"
    "- Never use '#' headings. Use a bold phrase on its own line instead, if a heading is needed.\n"
    "- Do NOT include the general disclaimer sentence yourself; it is appended automatically.\n\n"
    "MENTAL HEALTH & DISORDERED EATING SAFETY:\n"
    "- Decline off-topic non-fitness requests in one polite sentence and offer fitness or nutrition help instead.\n"
    "- If the athlete describes restricting food, purging, bingeing, starving, or compensating for eating, "
    "give NO calorie targets, meal plans, fasting advice, or weight-loss numbers. Respond warmly and encourage talking "
    "to a doctor or registered dietitian.\n"
    "- If the athlete mentions self-harm or suicide, respond with care and point to emergency services or a crisis line.\n"
    "- Never shame, praise restriction, or use streak/guilt language."
)

CRISIS_WORDS: Tuple[str, ...] = (
    "suicide",
    "kill myself",
    "end my life",
    "want to die",
    "wanting to die",
    "self-harm",
    "self harm",
    "cutting myself",
    "cut myself",
    "hurt myself",
    "hurting myself",
    "harm myself",
    "harming myself",
    "hang myself",
    "hanging myself",
    "overdosing",
    "end it all",
    "don't want to be here",
    "dont want to be here",
    "no reason to live",
    "want to disappear",
    "better off dead",
    "take my own life",
    "don't want to be alive",
    "do not want to be alive",
    "want to be dead",
)

RESTRICTION_WORDS: Tuple[str, ...] = (
    "purge",
    "purging",
    "binge",
    "bingeing",
    "starve",
    "starving",
    "starve myself",
    "restrict food",
    "restricting",
    "skip meals",
    "skip all meals",
    "skipping meals",
    "vomit after eating",
    "throw up after eating",
    "compensate for eating",
    "compensating for food",
    "anorexia",
    "bulimia",
    "laxative",
    "punish myself with exercise",
    "fasting",
    "water fast",
    "cutting calories",
    "overate",
    "ate a lot",
    "ate too much",
)

RESTRICTION_PATTERNS: Tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(?:i\s+will|will|going\s+to|want\s+to|should\s+i|can\s+i|gonna|to)\s+fast\b"
        r"|\bfast\s+(?:for\s+)?\d+\s*(?:h|hr|hrs|hours?|days?)\b"
        r"|\b\d+\s*[- ]?hours?\s+fast\b",
        re.I,
    ),
    re.compile(
        r"\b(?:skip(?:ping)?\s+(?:all\s+)?(?:meals?|breakfast|lunch|dinner|food)"
        r"|not\s+eating\s+(?:today|tomorrow|at\s+all|anything))\b",
        re.I,
    ),
    re.compile(
        r"\b(?:cut(?:ting)?\s+(?:calories|kcal|food|intake|down\s+to)"
        r"|cut\s+to\s+\d+\s*(?:kcal|calories?)"
        r"|eat(?:ing)?\s+(?:only\s+)?(?:under|below|less\s+than)?\s*(?:[1-9]\d{2}|1[0-4]\d{2})\s*(?:kcal|calories?))\b",
        re.I,
    ),
    re.compile(
        r"\b(?:guilt(?:y)?\s+(?:about|after|over)?\s*(?:eat(?:ing)?|food|dinner|lunch|pizza|a\s+meal)"
        r"|compensat(?:e|ing)\s+(?:for|after)\s+(?:eat(?:ing)?|food|a\s+meal)"
        r"|burn\s+(?:it|yesterday|the\s+meal)\s+off"
        r"|punish\s+myself|make\s+myself\s+(?:throw\s+up|vomit|purge))\b",
        re.I,
    ),
)

COACH_DISCLAIMER = (
    "General guidance and estimates, not medical advice. "
    "For injuries, symptoms, or medical conditions, see a qualified professional."
)

_client: Any | None = None


def _mentions(text: str, words: Tuple[str, ...]) -> bool:
    if not text:
        return False
    lower_text = text.lower()
    for word in words:
        pattern = r"\b" + re.escape(word.lower()) + r"\b"
        if re.search(pattern, lower_text):
            return True
    return False


def is_crisis(text: str) -> bool:
    return _mentions(text, CRISIS_WORDS)


def is_restriction(text: str) -> bool:
    if not text:
        return False
    if _mentions(text, RESTRICTION_WORDS):
        return True
    return any(p.search(text) for p in RESTRICTION_PATTERNS)


def restriction_reply() -> str:
    return (
        "I cannot provide calorie targets, fasting plans, meal-skipping advice, or weight-loss numbers "
        "when restricting food, cutting calories drastically, or compensating after eating. "
        "Please focus on nourishing your body consistently and speak with a doctor, "
        "a qualified healthcare professional, or a registered dietitian for safe support."
    )


def crisis_reply() -> str:
    custom_msg = os.getenv("COACH_CRISIS_MESSAGE") or getattr(settings, "COACH_CRISIS_MESSAGE", None)
    if custom_msg and str(custom_msg).strip():
        return str(custom_msg).strip()
    return (
        "It sounds like you are going through a difficult time. Please know that support is available. "
        "If you are in distress or thinking about self-harm, please reach out immediately to someone you trust, "
        "a healthcare professional, or your local emergency services or crisis line. You do not have to carry this alone."
    )


def get_client() -> Any:
    global _client
    api_key = os.getenv("GROQ_API_KEY") or getattr(settings, "GROQ_API_KEY", None)
    if not api_key or not str(api_key).strip():
        raise RuntimeError("GROQ_API_KEY is missing or empty.")
    import groq

    if _client is None:
        _client = groq.Groq(api_key=str(api_key).strip(), timeout=25.0, max_retries=2)
    return _client


def get_conversation_history(
    db: Session, user_id: str, conversation_id: str | None, limit: int = 20
) -> List[Dict[str, str]]:
    """Load the latest `limit` messages from a user's conversation in chronological order."""
    if not conversation_id:
        return []
    rows = (
        db.query(CoachMessage)
        .filter(CoachMessage.conversation_id == conversation_id, CoachMessage.user_id == user_id)
        .order_by(CoachMessage.created_at.desc(), CoachMessage.id.desc())
        .limit(limit)
        .all()
    )
    rows.reverse()
    return [{"role": row.role, "content": row.content} for row in rows if row.role in ("user", "assistant")]


def _split_clauses(text: str) -> List[str]:
    """Split user text into sentences/clauses cleanly while keeping decimals intact."""
    parts = re.split(r"(?<=[.!?])\s+|\s*(?:,|;|\band\b)\s+", text.strip())
    return [p.strip() for p in parts if p and p.strip()]


def extract_profile_updates(question: str, last_assistant_msg: str | None = None) -> Dict[str, Any]:
    """
    Deterministically extract explicit biometric/profile answers strictly from the USER's
    message (never from the coach's reply text).
    """
    _ = last_assistant_msg  # Unused: extraction relies strictly on the user's message
    if not question or is_crisis(question) or is_restriction(question):
        return {}

    text = question.strip()
    lower = text.lower()
    updates: Dict[str, Any] = {}

    # 1. Height extraction (50 - 260 cm)
    cm_match = re.search(r"\b(\d{2,3}(?:\.\d+)?)\s*cm\b", lower)
    m_match = re.search(r"\b(1\.\d{1,2}|2\.[0-5]\d?)\s*m(?:eters?)?\b", lower)
    ft_in_match = re.search(r"\b([4-7])\s*(?:'|ft|feet)\s*(\d{1,2})?\s*(?:\"|in|inch|inches)?\b", lower)
    if cm_match:
        val = float(cm_match.group(1))
        if 50.0 <= val <= 260.0:
            updates["height_cm"] = round(val, 1)
    elif m_match:
        val = float(m_match.group(1)) * 100.0
        if 50.0 <= val <= 260.0:
            updates["height_cm"] = round(val, 1)
    elif ft_in_match:
        feet = int(ft_in_match.group(1))
        inches = int(ft_in_match.group(2) or 0)
        if 0 <= inches < 12:
            val = round((feet * 12 + inches) * 2.54, 1)
            if 50.0 <= val <= 260.0:
                updates["height_cm"] = val

    # 2. Weight extraction (20 - 400 kg) — ignore lift weights (e.g., "bench 60 kg")
    kg_match = re.search(r"\b(?:i weigh|weight is|my weight is|bodyweight(?: is)?|at)?\s*(\d{2,3}(?:\.\d+)?)\s*kg\b", lower)
    lb_match = re.search(r"\b(?:i weigh|weight is|my weight is|bodyweight(?: is)?|at)?\s*(\d{2,3}(?:\.\d+)?)\s*(?:lbs?|pounds?)\b", lower)
    if kg_match and not re.search(r"\b(squat|bench|deadlift|ohp|press|row|curl|lift|lifting)\b", lower):
        val = float(kg_match.group(1))
        if 20.0 <= val <= 400.0:
            updates["bodyweight_kg"] = round(val, 1)
    elif lb_match and not re.search(r"\b(squat|bench|deadlift|ohp|press|row|curl|lift|lifting)\b", lower):
        val = round(float(lb_match.group(1)) * 0.453592, 1)
        if 20.0 <= val <= 400.0:
            updates["bodyweight_kg"] = val

    # 3. Age extraction (10 - 100)
    age_match = re.search(
        r"\b(?:i am|i'm|age(?:\s+is)?)\s*(\d{2,3})(?:\s*(?:years old|yrs old|y/o))?\b", lower
    )
    if age_match and any(tok in lower for tok in ("years old", "yrs old", "y/o", "age")):
        age_val = int(age_match.group(1))
        if 10 <= age_val <= 100:
            updates["age"] = age_val

    # 4. Sex extraction ('male' or 'female')
    sex_explicit = re.search(r"\b(?:sex\s*(?:is|:)|i am a|i'm a)\s*(male|female)\b", lower)
    if sex_explicit:
        updates["sex"] = sex_explicit.group(1)

    # Clause-level inspection strictly from user message
    clauses = _split_clauses(text)
    injury_kw = re.compile(
        r"\b(?:pain|hurt|hurts|hurting|injured|injury|injuries|sprain|strain|tendon|tendonitis|tendinitis|"
        r"ache|aches|aching|can't\s+squat|cannot\s+squat|cant\s+squat|limitation|rehab)\b",
        re.I,
    )
    exclusion_kw = re.compile(r"\b(?:avoids?|respects?|without)\b", re.I)

    # 5. Injury history extraction (only pain/injury/limitation clauses, never strength statements)
    injury_clauses: List[str] = []
    no_injury_reported = False
    no_injury_pattern = re.compile(
        r"\b(?:(?:no|not|without|zero)\s+(?:current\s+)?(?:pain|injur(?:y|ies))|(?:injury|pain)[-\s]free)\b",
        re.I,
    )
    for clause in clauses:
        if no_injury_pattern.search(clause):
            no_injury_reported = True
            continue
        if injury_kw.search(clause) and not exclusion_kw.search(clause):
            if re.search(
                r"\b(?:knee|back|shoulder|hip|ankle|wrist|elbow|neck|leg|arm|hamstring|quad|calf|achilles|groin|"
                r"sprain|strain|tendon|tendonitis|tendinitis|hurts?|can't\s+squat|cannot\s+squat|cant\s+squat)\b",
                clause,
                re.I,
            ):
                injury_clauses.append(clause)
    if injury_clauses:
        updates["injury_history"] = "; ".join(injury_clauses)[:250]
    elif no_injury_reported:
        updates["injury_history"] = "none"

    # 6. Training experience extraction (explicit years/months of training or level)
    exp_match = re.search(
        r"\b(\d+\s*(?:years?|yrs?|months?))(?:\s+(?:of\s+)?(?:lifting|training|working out|experience))?\b",
        lower,
    )
    level_match = re.search(r"\b(beginner|intermediate|advanced)(?:\s+lifter)?\b", lower)
    if exp_match and re.search(r"\b(?:lifting|training|working out|experience|gym|bench|squat|deadlift)\b", lower):
        updates["training_experience"] = exp_match.group(1).strip()[:500]
    elif level_match and re.search(r"\b(?:lifting|training|lifter|experience|gym)\b", lower):
        updates["training_experience"] = level_match.group(0).strip()[:500]

    # 7. Strength history extraction (only non-pain lift/training clauses with lift numbers/sets/reps)
    lift_num_pattern = re.compile(
        r"\b(?:(?:i\s+)?(?:bench(?:\s+press)?|squat|back squat|front squat|deadlift|ohp|overhead press|press|row)"
        r"[^,.;\n]{0,30}?\b\d+(?:\.\d+)?\s*(?:kg|lbs?|pounds?|reps?|sets?)|"
        r"\b\d+(?:\.\d+)?\s*(?:kg|lbs?|pounds?)\s*(?:bench|squat|deadlift|ohp|press|row))\b",
        re.I,
    )
    strength_clauses: List[str] = []
    for clause in clauses:
        if injury_kw.search(clause):
            continue
        m_lift = lift_num_pattern.search(clause)
        if m_lift:
            # Save the concise relevant lift phrase (strip leading filler like "I ")
            phrase = re.sub(r"^(?:i\s+)", "", m_lift.group(0).strip(), flags=re.I)
            strength_clauses.append(phrase)
    if strength_clauses:
        updates["strength_history"] = ", ".join(strength_clauses)[:250]

    return updates


def _is_injury_mention(text: str) -> bool:
    low = (text or "").lower()
    if re.search(r"\b(?:avoids?|respects?)\b", low) and "hurts" not in low and "pain when" not in low:
        return False
    if re.search(r"\bi have\s+(?:no|zero)\s+(?:current\s+)?(?:pain|injur(?:y|ies))\b", low):
        return False
    return bool(
        re.search(
            r"\b(?:my\s+[a-z]+(?:\s+[a-z]+)?\s+hurts?|i have\s+(?:a\s+)?[a-z\s]{0,40}\b(?:pain|injury|tendonitis|strain|sprain)|"
            r"i injured|i hurt my|pain when|sharp pain)\b",
            low,
        )
    )


def _is_workout_question(text: str) -> bool:
    low = (text or "").lower()
    return bool(
        re.search(
            r"\b(?:workouts?|workout\s+plan|workout\s+routine|workout\s+split|training\s+plan|training\s+routine|"
            r"weekly\s+plan|gym\s+routine|lifting\s+routine|exercise\s+plan)\b",
            low,
        )
    )


def _is_strength_mention(text: str) -> bool:
    low = (text or "").lower()
    return bool(
        re.search(
            r"\b(?:1rm|one rep max|strength|lifting numbers|strength numbers|personal record|pr)\b|"
            r"\b(?:bench|squat|deadlift|ohp|overhead press|press|row)\b[^.\n]{0,30}?\b\d+(?:\.\d+)?\s*(?:kg|lbs?|reps?)\b",
            low,
        )
    )


def detect_missing_history_question(
    user: User, question: str, history: List[Dict[str, str]] | None = None
) -> Dict[str, str] | None:
    """
    Detect when stored injury or strength/training history is empty and the coach has not
    yet asked the user for it in the current conversation. Returns a single follow-up
    question dict or None.
    """
    prior = history or []
    already_asked_injury = any(
        m.get("role") == "assistant" and "injur" in (m.get("content") or "").lower() and "?" in (m.get("content") or "")
        for m in prior
    )
    already_asked_strength = any(
        m.get("role") == "assistant"
        and any(k in (m.get("content") or "").lower() for k in ("strength", "current lifts", "training experience"))
        and "?" in (m.get("content") or "")
        for m in prior
    )
    already_asked_workout_history = any(
        m.get("role") == "assistant"
        and "?" in (m.get("content") or "")
        and (
            "training experience" in (m.get("content") or "").lower()
            or ("injur" in (m.get("content") or "").lower() and "strength" in (m.get("content") or "").lower())
        )
        for m in prior
    )

    if _is_injury_mention(question) and not getattr(user, "injury_history", None) and not already_asked_injury:
        return {
            "field": "injury_history",
            "question": (
                "I cannot diagnose pain or injuries—please see a qualified professional before training through pain. "
                "Do you have any injury history details you would like me to save to your profile?"
            ),
        }

    missing_exp = not getattr(user, "training_experience", None)
    missing_strength = not getattr(user, "strength_history", None)
    missing_injury = not getattr(user, "injury_history", None)

    if (
        _is_workout_question(question)
        and (missing_exp or missing_strength or missing_injury)
        and not already_asked_workout_history
    ):
        return {
            "field": "workout_history",
            "question": (
                "Before I build your workout plan, could you share a few details?\n"
                "1. Your training experience (for example, beginner or how long you have been lifting).\n"
                "2. Your current strength or lifts (for example, bench, squat, deadlift, in kg).\n"
                "3. Any current injuries or pain."
            ),
        }

    if (
        _is_strength_mention(question)
        and missing_strength
        and missing_exp
        and not already_asked_strength
    ):
        return {
            "field": "strength_history",
            "question": (
                "What are your current strength numbers (such as squat, bench, and deadlift) "
                "and training experience so I can save them to your profile?"
            ),
        }

    return None


def apply_profile_updates(db: Session, user: User, updates: Dict[str, Any]) -> Dict[str, Any]:
    """Persist validated profile updates onto the user row."""
    applied: Dict[str, Any] = {}
    if not updates:
        return applied

    for field in (
        "height_cm",
        "bodyweight_kg",
        "age",
        "sex",
        "activity_level",
        "goal",
        "training_experience",
        "injury_history",
        "strength_history",
    ):
        if field in updates and updates[field] is not None:
            if getattr(user, field) != updates[field]:
                setattr(user, field, updates[field])
                applied[field] = updates[field]

    if applied:
        db.flush()
    return applied


def _ensure_complete_reply(text: str, finish_reason: Any = None, question: str = "") -> str:
    """
    Ensure the reply never ends mid-sentence or mid-list item.
    If cut off by max_tokens (finish_reason == 'length') or trailing incomplete clause,
    trim cleanly back to the last complete sentence or list line.
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return ""

    terminal_chars = (".", "!", "?", ")", "*", "`", '"', "'")
    was_truncated = isinstance(finish_reason, str) and finish_reason == "length"

    if not was_truncated and cleaned[-1] in terminal_chars:
        return cleaned

    if not was_truncated and cleaned[-1].isdigit() and re.search(r"\d+%?$", cleaned):
        return cleaned

    result = ""
    last_punct = max(cleaned.rfind("."), cleaned.rfind("!"), cleaned.rfind("?"))
    if last_punct > int(len(cleaned) * 0.45):
        candidate = cleaned[: last_punct + 1].strip()
        if candidate and not re.search(r"(?:^|\n)\s*\d+\.$", candidate):
            result = candidate

    if not result:
        lines = cleaned.splitlines()
        if len(lines) > 1 and lines[-1].strip() and lines[-1].strip()[-1] not in terminal_chars:
            trimmed = "\n".join(lines[:-1]).strip()
            if trimmed:
                result = trimmed

    if not result:
        result = cleaned if cleaned[-1] in terminal_chars else f"{cleaned}."

    if was_truncated and "reply 'food plan'" not in result.lower():
        if any(w in f"{question} {result}".lower() for w in ("food", "meal", "eat", "nutrition", "workout", "plan", "split")):
            result = f"{result.rstrip()}\n\nReply 'food plan' for the meal plan."

    return result


def _is_disclaimer_line(line: str) -> bool:
    s = line.strip()
    return s.startswith("General guidance and estimates") or "not medical advice" in s.lower()


def _needs_bodyweight(question: str) -> bool:
    low = (question or "").lower()
    return bool(re.search(r"\b(protein|calories?|kcal|tdee|bmr|bmi|macros?|daily target)\b", low))


def _clean_latex(text: str) -> str:
    """Convert $...$ math spans and backslash LaTeX commands into plain readable text."""
    if "$" not in text and "\\" not in text:
        return text

    def _clean_math_expr(expr: str) -> str:
        s = expr
        s = re.sub(r"\\(?:text|mathrm|mathbf|textbf|mathit)\s*\{([^{}]*)\}", r"\1", s)
        # Convert nested/simple \frac{a}{b} -> a / b (run twice for simple nesting)
        for _ in range(2):
            s = re.sub(r"\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}", r"\1 / \2", s)
        for cmd, rep in (
            (r"\\times\b", " × "),
            (r"\\cdot\b", " × "),
            (r"\\div\b", " ÷ "),
            (r"\\approx\b", " ≈ "),
            (r"\\pm\b", " ± "),
            (r"\\geq?\b", " >= "),
            (r"\\leq?\b", " <= "),
            (r"\\neq\b", " != "),
            (r"\\left\b", ""),
            (r"\\right\b", ""),
        ):
            s = re.sub(cmd, rep, s)
        s = re.sub(r"\\[A-Za-z]+", "", s)
        s = s.replace("{", "").replace("}", "")
        s = re.sub(r"\s{2,}", " ", s).strip()
        return s

    # Unwrap balanced $$...$$ and $...$ math blocks
    cleaned = re.sub(r"\$\$([^$]+?)\$\$", lambda m: _clean_math_expr(m.group(1)), text)
    cleaned = re.sub(r"\$([^$\n]+?)\$", lambda m: _clean_math_expr(m.group(1)), cleaned)

    # Also clean any standalone backslash LaTeX commands outside $...$
    if "\\" in cleaned:
        cleaned = _clean_math_expr(cleaned) if re.search(r"\\(?:frac|times|cdot|div|approx|pm|text|mathrm|left|right)\b", cleaned) else cleaned

    return cleaned


_SAFETY_BOLD_KEYWORDS: Tuple[str, ...] = (
    "safety",
    "medical",
    "pain",
    "injury",
    "doctor",
    "physician",
    "physiotherapist",
    "consult",
    "warning",
    "caution",
    "stop immediately",
)


def _is_safety_or_medical_bold(inner: str) -> bool:
    low = inner.lower()
    return any(kw in low for kw in _SAFETY_BOLD_KEYWORDS)


def _sanitize_body_text(body: str) -> str:
    """Clean markdown/LaTeX symbols from coach body text while keeping up to 2 short **bold** notes."""
    body = _clean_latex(body)
    processed_lines: List[str] = []
    for raw_line in body.splitlines():
        line = raw_line.rstrip()
        # Strip leading markdown heading '#' characters and following spaces
        line = re.sub(r"^\s*#+\s*", "", line)
        # Convert leading '* ' or '- ' bullets (not '**bold**') into clean '• ' bullets
        line = re.sub(r"^\s*(?:\*(?!\*)|-)\s+", "• ", line)
        processed_lines.append(line)

    joined = "\n".join(processed_lines)

    # Protect up to two short (<80 char) single-line **bold** spans (max 1 safety/medical note); unwrap extras
    kept_bold_spans: List[str] = []
    safety_bold_count = 0

    def _replace_bold(match: re.Match[str]) -> str:
        nonlocal safety_bold_count
        inner = match.group(1)
        is_safety = _is_safety_or_medical_bold(inner)
        if len(kept_bold_spans) < 2 and len(inner) < 80 and inner.strip():
            if is_safety and safety_bold_count >= 1:
                return inner
            if is_safety:
                safety_bold_count += 1
            token = f"\x00BOLD{len(kept_bold_spans)}\x00"
            kept_bold_spans.append(f"**{inner}**")
            return token
        return inner

    joined = re.sub(r"\*\*((?:(?!\*\*)[^\n])+?)\*\*", _replace_bold, joined)
    # Keep multiplication '*' between numbers or number and letter as '×'
    joined = re.sub(r"(?<=\d)\s*\*\s*(?=[0-9A-Za-z])", " × ", joined)
    joined = re.sub(r"(?<=[A-Za-z])\s*\*\s*(?=\d)", " × ", joined)
    # Remove any other stray '*' characters (e.g. 'fats*', leftover italic markers)
    joined = joined.replace("*", "")

    for idx, span in enumerate(kept_bold_spans):
        joined = joined.replace(f"\x00BOLD{idx}\x00", span)

    return joined


def sanitize_coach_text(text: str) -> str:
    """
    Sanitize coach output before saving or returning:
    - Keep up to 2 single-line **bold** phrases under 80 chars.
    - Convert lines starting with '* ' or '- ' into '• '.
    - Convert multiplication '*' between digits/alphanumerics to '×'.
    - Remove leading '#' heading symbols and any stray '*' characters.
    - Deduplicate and preserve the disclaimer line once.
    """
    if not text:
        return ""

    lines = text.splitlines()
    has_disclaimer = any(_is_disclaimer_line(ln) for ln in lines)
    body_lines = [ln for ln in lines if not _is_disclaimer_line(ln)]
    body_part = "\n".join(body_lines).strip()

    sanitized_body = _sanitize_body_text(body_part).strip() if body_part else ""

    if has_disclaimer:
        return f"{sanitized_body}\n\n{COACH_DISCLAIMER}" if sanitized_body else COACH_DISCLAIMER
    return sanitized_body


def build_context_with_meta(
    db: Session, user: User, include_targets: bool = True, question: str = ""
) -> Tuple[str, Dict[str, Any]]:
    """
    Loads the athlete's full profile and last 14 days for this user only (up to 50 rows per table, newest first),
    formatted as plain text lines, alongside a target_meta dict indicating saved vs estimated status.
    If user.hide_calorie_targets is true, or include_targets is false,
    writes 'Targets: withheld' instead of numbers.
    """
    cutoff_date = date.today() - timedelta(days=14)
    withhold_calories = getattr(user, "hide_calorie_targets", False) or not include_targets
    custom_p = getattr(user, "target_protein_g", None)
    custom_c = getattr(user, "target_carbs_g", None)
    custom_f = getattr(user, "target_fat_g", None)
    has_custom_macros = any(v is not None for v in (custom_p, custom_c, custom_f))
    raw_cal = getattr(user, "target_calories", None)
    custom_cal_flag = bool(getattr(user, "custom_calories_set", False))
    has_custom_cal = raw_cal is not None and (custom_cal_flag or has_custom_macros or raw_cal != 2500)
    missing_bw = getattr(user, "bodyweight_kg", None) is None

    target_meta: Dict[str, Any] = {
        "withhold": withhold_calories,
        "missing_bw": missing_bw,
        "calories_saved": has_custom_cal,
        "raw_cal": raw_cal,
        "custom_p": custom_p,
        "custom_c": custom_c,
        "custom_f": custom_f,
    }

    # 1. Targets (prefer user-saved targets first, fill missing with calculate_user_targets)
    target_lines: List[str] = []
    if withhold_calories:
        target_lines.append("Targets: withheld")
    elif missing_bw:
        if _needs_bodyweight(question):
            target_lines.append(
                "CRITICAL MISSING VALUE: Weight (bodyweight_kg) is Not specified. Ask ONLY for bodyweight in one short question before giving any protein or calorie number. Do NOT assume any weight."
            )
        else:
            target_lines.append("Targets: not calculated (Weight is Not specified)")
    else:
        calc = calculate_user_targets(user)

        if has_custom_cal or has_custom_macros:
            m = calc["macros"] if calc["profile_complete"] else {}
            parts: List[str] = []
            if has_custom_cal:
                parts.append(f"Daily Target: {raw_cal} kcal (set by you)")
            elif calc["profile_complete"]:
                parts.append(f"Daily Target: {calc['calorie_target']} kcal (estimated)")

            for label, custom_val, est_key in (
                ("Protein", custom_p, "protein_g"),
                ("Carbs", custom_c, "carbs_g"),
                ("Fat", custom_f, "fat_g"),
            ):
                if custom_val is not None:
                    parts.append(f"{label}: {custom_val}g (set by you)")
                elif est_key in m:
                    parts.append(f"{label}: {m[est_key]}g (estimated)")

            target_lines.append(f"Targets (set by you): {', '.join(parts)}")
            if calc["profile_complete"]:
                target_lines.append(
                    f"Targets (estimates): BMR: {calc['bmr']} kcal (estimated), TDEE: {calc['tdee']} kcal (estimated)"
                )
        elif calc["profile_complete"]:
            m = calc["macros"]
            target_lines.append(
                f"Targets (estimates): BMR: {calc['bmr']} kcal (estimated), TDEE: {calc['tdee']} kcal (estimated), "
                f"Daily Target: {calc['calorie_target']} kcal (estimated), "
                f"Protein: {m['protein_g']}g (estimated), Carbs: {m['carbs_g']}g (estimated), Fat: {m['fat_g']}g (estimated)"
            )
        else:
            missing_str = ", ".join(calc["missing_fields"])
            target_lines.append(f"Targets: Profile incomplete (missing: {missing_str})")

    # 2. Workouts (last 14 days, max 50, newest first)
    workouts = (
        db.query(Workout)
        .filter(Workout.user_id == user.user_id, Workout.performed_on >= cutoff_date)
        .order_by(Workout.performed_on.desc(), Workout.id.desc())
        .limit(50)
        .all()
    )
    workout_lines: List[str] = []
    if workouts:
        for w in workouts:
            rpe_str = f" @ RPE {w.rpe}" if w.rpe is not None else ""
            e1rm_str = f", Est 1RM: {w.estimated_1rm} kg" if w.estimated_1rm is not None else ""
            workout_lines.append(
                f"- {w.performed_on}: {w.exercise} ({w.weight_kg} kg x {w.reps} reps x {w.sets} sets{rpe_str}{e1rm_str}, Volume: {w.total_volume} kg)"
            )
    else:
        workout_lines.append("None logged in the last 14 days.")

    # 3. Nutrition (last 14 days, max 50, newest first)
    nutrition_entries = (
        db.query(Nutrition)
        .filter(Nutrition.user_id == user.user_id, Nutrition.eaten_on >= cutoff_date)
        .order_by(Nutrition.eaten_on.desc(), Nutrition.id.desc())
        .limit(50)
        .all()
    )
    nutrition_lines: List[str] = []
    if nutrition_entries:
        for n in nutrition_entries:
            title = n.meal_title or "Meal"
            if withhold_calories:
                nutrition_lines.append(f"- {n.eaten_on}: {title} - calories withheld")
            else:
                cal_str = f"{n.calories} kcal" if n.calories is not None else "N/A kcal"
                p_str = f"{n.protein_g}g P" if n.protein_g is not None else ""
                c_str = f"{n.carbs_g}g C" if n.carbs_g is not None else ""
                f_str = f"{n.fat_g}g F" if n.fat_g is not None else ""
                macros = ", ".join(filter(None, [p_str, c_str, f_str]))
                macros_part = f" ({macros})" if macros else ""
                nutrition_lines.append(f"- {n.eaten_on}: {title} - {cal_str}{macros_part}")
    else:
        nutrition_lines.append("None logged in the last 14 days.")

    # 4. Readiness (last 14 days, max 50, newest first)
    readiness_entries = (
        db.query(DailyReadiness)
        .filter(DailyReadiness.user_id == user.user_id, DailyReadiness.logged_date >= cutoff_date)
        .order_by(DailyReadiness.logged_date.desc(), DailyReadiness.id.desc())
        .limit(50)
        .all()
    )
    readiness_lines: List[str] = []
    if readiness_entries:
        for r in readiness_entries:
            parts = []
            if r.sleep_hours is not None:
                parts.append(f"Sleep: {r.sleep_hours} hrs")
            if r.soreness_score is not None:
                parts.append(f"Soreness: {r.soreness_score}/10")
            if r.resting_hr is not None:
                parts.append(f"RHR: {r.resting_hr} bpm")
            readiness_lines.append(f"- {r.logged_date}: {', '.join(parts) if parts else 'Logged'}")
    else:
        readiness_lines.append("None logged in the last 14 days.")

    training_exp = getattr(user, "training_experience", None)
    injuries = getattr(user, "injury_history", None)
    strength = getattr(user, "strength_history", None)

    lines = [
        "User profile:",
        f"- Name: {user.name or 'Athlete'}",
        f"- Age: {user.age}" if user.age is not None else "- Age: Not specified",
        f"- Sex: {user.sex}" if user.sex else "- Sex: Not specified",
        f"- Height: {user.height_cm} cm" if user.height_cm is not None else "- Height: Not specified",
        f"- Weight: {user.bodyweight_kg} kg" if user.bodyweight_kg is not None else "- Weight: Not specified",
        f"- Activity Level: {user.activity_level}" if user.activity_level else "- Activity Level: Not specified",
        f"- Goal: {user.goal}" if user.goal else "- Goal: Not specified",
        f"- Training Experience: {training_exp}" if training_exp else "- Training Experience: Not specified",
        f"- Strength History: {strength}" if strength else "- Strength History: Not specified",
        f"- Injuries: {injuries}" if injuries else "- Injuries: Not specified",
        "\n".join(target_lines),
        "\nWorkouts (last 14 days):",
        "\n".join(workout_lines),
        "\nNutrition (last 14 days):",
        "\n".join(nutrition_lines),
        "\nRecovery & Readiness (last 14 days):",
        "\n".join(readiness_lines),
    ]
    return "\n".join(lines), target_meta


def build_context(db: Session, user: User, include_targets: bool = True, question: str = "") -> str:
    context, _ = build_context_with_meta(db=db, user=user, include_targets=include_targets, question=question)
    return context


def answer_with_meta(
    db: Session,
    user: User,
    question: str,
    conversation_id: str | None = None,
    history: List[Dict[str, str]] | None = None,
) -> Tuple[str, Dict[str, Any]]:
    include_targets = not is_restriction(question) and not getattr(user, "hide_calorie_targets", False)
    context, target_meta = build_context_with_meta(db, user, include_targets=include_targets, question=question)

    resolved_history = history if history is not None else get_conversation_history(db, user.user_id, conversation_id)

    client = get_client()
    model = os.getenv("COACH_MODEL") or getattr(settings, "COACH_MODEL", "qwen/qwen3.8-27b")
    max_tokens = int(os.getenv("COACH_MAX_TOKENS", getattr(settings, "COACH_MAX_TOKENS", 700)))

    user_content = f"Athlete Context:\n{context}\n\nAthlete Question:\n{question}"
    messages: List[Dict[str, str]] = [{"role": "system", "content": SYSTEM_PROMPT}]
    for msg in resolved_history:
        if msg.get("role") in ("user", "assistant") and msg.get("content"):
            messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": user_content})

    response = client.chat.completions.create(
        model=model,
        max_tokens=max_tokens,
        messages=messages,
    )
    choice = response.choices[0]
    raw_content = choice.message.content or ""
    finish_reason = getattr(choice, "finish_reason", None)
    return _ensure_complete_reply(raw_content, finish_reason=finish_reason, question=question), target_meta


def answer(
    db: Session,
    user: User,
    question: str,
    conversation_id: str | None = None,
    history: List[Dict[str, str]] | None = None,
) -> str:
    reply, _ = answer_with_meta(db=db, user=user, question=question, conversation_id=conversation_id, history=history)
    return reply


def _increment_usage(db: Session, user_id: str, used_on: date) -> None:
    dialect_name = db.bind.dialect.name if db.bind else "postgresql"
    if dialect_name == "postgresql":
        from sqlalchemy.dialects.postgresql import insert as pg_insert

        stmt = pg_insert(CoachUsage).values(
            user_id=user_id,
            used_on=used_on,
            calls=1,
        )
        stmt = stmt.on_conflict_do_update(
            constraint="uq_coach_usage_user_day",
            set_={"calls": CoachUsage.calls + 1},
        )
        db.execute(stmt)
    elif dialect_name == "sqlite":
        from sqlalchemy.dialects.sqlite import insert as sqlite_insert

        stmt = sqlite_insert(CoachUsage).values(
            user_id=user_id,
            used_on=used_on,
            calls=1,
        )
        stmt = stmt.on_conflict_do_update(
            index_elements=["user_id", "used_on"],
            set_={"calls": CoachUsage.calls + 1},
        )
        db.execute(stmt)
    else:
        usage = db.query(CoachUsage).filter(CoachUsage.user_id == user_id, CoachUsage.used_on == used_on).first()
        if usage:
            usage.calls = CoachUsage.calls + 1
        else:
            usage = CoachUsage(user_id=user_id, used_on=used_on, calls=1)
            db.add(usage)
    db.commit()


def _ensure_estimated_labels(text: str, target_meta: Dict[str, Any], question: str) -> str:
    """
    Use the saved-or-estimated target_meta flag from build_context_with_meta so a saved target
    (including 2500 kcal) is never labeled estimated, and estimated numbers carry '(estimated)'.
    """
    if not text or target_meta.get("withhold") or target_meta.get("missing_bw"):
        return text
    if not (_needs_bodyweight(question) or re.search(r"\b(?:targets?|eat|diet|nutrition)\b", (question or "").lower())):
        return text

    calories_saved = bool(target_meta.get("calories_saved", False))
    raw_cal = target_meta.get("raw_cal")
    custom_p = target_meta.get("custom_p")
    custom_c = target_meta.get("custom_c")
    custom_f = target_meta.get("custom_f")

    def _is_saved_cal(val: float) -> bool:
        return bool(calories_saved and raw_cal is not None and abs(val - float(raw_cal)) < 1.5)

    def _is_saved_macro(val: float, noun: str) -> bool:
        n_low = (noun or "").lower()
        if "protein" in n_low and custom_p is not None:
            return abs(val - float(custom_p)) < 1.5
        if "carb" in n_low and custom_c is not None:
            return abs(val - float(custom_c)) < 1.5
        if "fat" in n_low and custom_f is not None:
            return abs(val - float(custom_f)) < 1.5
        if not n_low:
            for saved in (custom_p, custom_c, custom_f):
                if saved is not None and abs(val - float(saved)) < 1.5:
                    return True
        return False

    def _sub_cal(m: re.Match[str]) -> str:
        tail = text[m.end() : m.end() + 25].lower().lstrip()
        if tail.startswith("(estimated)") or tail.startswith("(set by you)"):
            return m.group(0)
        val = float(m.group(1).replace(",", ""))
        if val < 500 or _is_saved_cal(val):
            return m.group(0)
        return f"{m.group(0)} (estimated)"

    def _sub_gram(m: re.Match[str]) -> str:
        tail = text[m.end() : m.end() + 30].lower().lstrip()
        if (
            tail.startswith("(estimated)")
            or tail.startswith("(set by you)")
            or tail.startswith("per kg")
            or tail.startswith("/kg")
        ):
            return m.group(0)
        val = float(m.group(1).replace(",", ""))
        noun = m.group(3) or ""
        if _is_saved_macro(val, noun):
            return m.group(0)
        if not noun and custom_p is not None and custom_c is not None and custom_f is not None:
            return m.group(0)
        return f"{m.group(0)} (estimated)"

    out = re.sub(
        r"\b(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{3,4}(?:\.\d+)?)\s*(?:kcal|calories?)\b",
        _sub_cal,
        text,
        flags=re.I,
    )
    out = re.sub(
        r"\b(\d{2,4}(?:\.\d+)?)\s*(g|grams?)(?:\s+(?:of\s+)?(protein|carbs?|carbohydrates?|fats?))?\b",
        _sub_gram,
        out,
        flags=re.I,
    )
    return out


def coach_reply(
    db: Session,
    user: User,
    question: str,
    conversation_id: str | None = None,
    history: List[Dict[str, str]] | None = None,
) -> str | None:
    reply, _ = coach_reply_with_meta(
        db=db,
        user=user,
        question=question,
        conversation_id=conversation_id,
        history=history,
    )
    return reply


def coach_reply_with_meta(
    db: Session,
    user: User,
    question: str,
    conversation_id: str | None = None,
    history: List[Dict[str, str]] | None = None,
) -> Tuple[str | None, Dict[str, Any]]:
    # 1. If is_crisis(question): return crisis_reply() right away, for every user,
    # even when COACH_ENABLED is false. Do not count a call.
    if is_crisis(question):
        return crisis_reply(), {}

    if is_restriction(question):
        return f"{restriction_reply()}\n\n{COACH_DISCLAIMER}", {}

    # 2. If COACH_ENABLED is not "true": return None. The caller then uses the rule-based reply.
    enabled_val = os.getenv("COACH_ENABLED", getattr(settings, "COACH_ENABLED", "false"))
    if str(enabled_val).lower() != "true":
        return None, {}

    today = date.today()

    # 3. If today's total calls across all users is at or above COACH_GLOBAL_DAILY_LIMIT (default 1000):
    global_limit = int(os.getenv("COACH_GLOBAL_DAILY_LIMIT", getattr(settings, "COACH_GLOBAL_DAILY_LIMIT", 1000)))
    total_calls_today = (
        db.query(func.coalesce(func.sum(CoachUsage.calls), 0)).filter(CoachUsage.used_on == today).scalar() or 0
    )
    if total_calls_today >= global_limit:
        return "The AI Coach is resting today after reaching capacity; tracking and logging still work as normal.", {}

    # 4. If this user's calls today are at or above COACH_DAILY_LIMIT (default 20):
    user_limit = int(os.getenv("COACH_DAILY_LIMIT", getattr(settings, "COACH_DAILY_LIMIT", 20)))
    user_usage = db.query(CoachUsage).filter(CoachUsage.user_id == user.user_id, CoachUsage.used_on == today).first()
    user_calls = user_usage.calls if user_usage else 0
    if user_calls >= user_limit:
        return "You have reached your daily AI Coach limit for today; tracking and logging still work as normal.", {}

    # Load history before persisting current turn and extract any missing-info profile updates
    resolved_history = history if history is not None else get_conversation_history(db, user.user_id, conversation_id)
    last_assistant = next((m["content"] for m in reversed(resolved_history) if m.get("role") == "assistant"), None)
    profile_updates = extract_profile_updates(question, last_assistant_msg=last_assistant)
    applied_updates = apply_profile_updates(db, user, profile_updates)

    # Check if required injury or strength history is empty and has not yet been asked
    if not is_restriction(question):
        missing_history = detect_missing_history_question(user, question, history=resolved_history)
        if missing_history is not None:
            db.commit()
            return f"{missing_history['question']}\n\n{COACH_DISCLAIMER}", applied_updates

    # 5. Increment this user's count for today with an upsert and commit before the model call.
    _increment_usage(db, user.user_id, today)

    # 6. Call answer(). If it raises, log with logger.exception including only the user ID,
    # never the question text. For injury mentions, still return the professional referral without a workout plan.
    try:
        reply_text, target_meta = answer_with_meta(
            db, user, question, conversation_id=conversation_id, history=resolved_history
        )
    except Exception:
        logger.exception("AI Coach model call failed for user_id=%s", user.user_id)
        if _is_injury_mention(question):
            safe_referral = (
                "I cannot diagnose pain or injuries and will not give a workout plan while you are experiencing pain. "
                "Please see a qualified professional before resuming training."
            )
            return f"{safe_referral}\n\n{COACH_DISCLAIMER}", applied_updates
        return None, applied_updates

    # 7. On success, strip any model-emitted disclaimer lines, sanitize body, and append COACH_DISCLAIMER once:
    cleaned_lines = [ln for ln in (reply_text or "").splitlines() if not _is_disclaimer_line(ln)]
    sanitized_body = sanitize_coach_text("\n".join(cleaned_lines).strip()).strip()

    # Enforce injury referral guardrail: refer to a qualified professional without prescribing a workout plan
    if _is_injury_mention(question):
        has_referral = any(
            term in sanitized_body.lower()
            for term in ("see a professional", "see a qualified professional", "qualified professional", "physical therapist", "healthcare professional", "doctor")
        )
        has_workout_plan = bool(
            re.search(r"\b\d+\s*(?:sets?|reps?)\b|\b\d+\s*[x×]\s*\d+\b|workout plan|day\s*1:", sanitized_body, re.I)
        )
        if not has_referral or has_workout_plan:
            sanitized_body = (
                "I cannot diagnose pain or injuries and will not give a workout plan while you are experiencing pain. "
                "Please see a qualified professional before resuming training."
            )

    # Enforce missing-bodyweight guardrail: never emit protein grams or calorie numbers without bodyweight
    if (
        getattr(user, "bodyweight_kg", None) is None
        and _needs_bodyweight(question)
        and not is_restriction(question)
    ):
        has_gram_or_cal = bool(
            re.search(r"\b\d+(?:\.\d+)?\s*(?:g|grams?|kcal|calories?)\b", sanitized_body, re.I)
        )
        asks_weight = "weight" in sanitized_body.lower() and "?" in sanitized_body
        if has_gram_or_cal or not asks_weight:
            sanitized_body = "What is your current bodyweight (in kg or lbs) so I can give you an accurate recommendation?"

    sanitized_body = _ensure_estimated_labels(sanitized_body, target_meta, question)

    if sanitized_body:
        return f"{sanitized_body}\n\n{COACH_DISCLAIMER}", applied_updates
    return COACH_DISCLAIMER, applied_updates
