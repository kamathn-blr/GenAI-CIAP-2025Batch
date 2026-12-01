import re
import hashlib
from typing import Optional, List, Tuple
from datetime import datetime, timedelta
from app.models.entities import TaskModel
from app.models.schemas import ExtractedItem

def normalize_title(title: str) -> str:
    """Normalize task title by lowercasing, stripping punctuation, stop words."""
    cleaned = re.sub(r"[^\w\s]", "", title.lower())
    stop_words = {"the", "a", "an", "by", "on", "at", "for", "in", "to", "of", "and", "please", "submit"}
    tokens = [w for w in cleaned.split() if w not in stop_words]
    return " ".join(sorted(tokens))

def compute_dedupe_hash(channel_id: str, title: str, due_datetime_iso: Optional[str]) -> str:
    """Compute dedupe hash based on channel + normalized title + due date (PDF Section 10.1)."""
    norm_title = normalize_title(title)
    # Extract just the date part (YYYY-MM-DD) if available
    date_part = due_datetime_iso.split("T")[0] if due_datetime_iso and "T" in due_datetime_iso else (due_datetime_iso or "no-date")
    raw = f"{channel_id}|{norm_title}|{date_part}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()

def token_similarity(s1: str, s2: str) -> float:
    """Compute Jaccard token-set similarity between two titles."""
    tokens1 = set(normalize_title(s1).split())
    tokens2 = set(normalize_title(s2).split())
    if not tokens1 or not tokens2:
        return 0.0
    intersection = tokens1.intersection(tokens2)
    union = tokens1.union(tokens2)
    return len(intersection) / len(union)

def find_duplicate_task(
    existing_tasks: List[TaskModel],
    item: ExtractedItem,
    channel_id: str,
    threshold: float = 0.65
) -> Optional[TaskModel]:
    """
    Search for an existing duplicate task within the open tasks using dedupe hash or fuzzy title matching.
    """
    candidate_hash = compute_dedupe_hash(channel_id, item.title, item.due_datetime)
    
    for t in existing_tasks:
        # Exact dedupe hash match
        if t.dedupe_hash == candidate_hash:
            return t
        
        # Fuzzy similarity if due dates are identical or within 24 hours
        if t.due_at and item.due_datetime:
            try:
                item_due = datetime.fromisoformat(item.due_datetime).replace(tzinfo=None)
                task_due = t.due_at.replace(tzinfo=None)
                if abs((item_due - task_due).total_seconds()) <= 86400:
                    sim = token_similarity(t.title, item.title)
                    if sim >= threshold:
                        return t
            except Exception:
                pass

    return None
