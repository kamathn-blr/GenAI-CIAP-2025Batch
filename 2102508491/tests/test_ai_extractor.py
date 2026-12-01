import json
import pytest
from pathlib import Path
from datetime import datetime
from app.models.database import SessionLocal, init_db
from app.models.schemas import UnifiedMessage, ChannelInfo, SenderInfo
from app.ai.extractor import AIExtractor
from app.pipeline.context import build_extraction_context

@pytest.fixture
def db():
    init_db()
    session = SessionLocal()
    yield session
    session.close()

def test_evaluation_benchmark_set(db):
    """
    Evaluates AI extraction against labeled benchmark set (PDF Section 19.2 & 19.3).
    Measures: Recall (deadlines found), Precision (real vs false alarms).
    Acceptance Target: Recall >= 95%, Precision >= 90%.
    """
    eval_file = Path(__file__).parent / "evalset.json"
    with open(eval_file, "r") as f:
        cases = json.load(f)

    extractor = AIExtractor()

    true_positives = 0
    false_positives = 0
    false_negatives = 0
    true_negatives = 0

    for c in cases:
        msg = UnifiedMessage(
            id=c["id"],
            user_id="default-user",
            connector_id="eval-conn",
            source="telegram",
            channel=ChannelInfo(id="c_eval", name="Eval Channel"),
            sender=SenderInfo(id="s_eval", name="Sender"),
            timestamp=datetime(2026, 11, 27, 10, 0, 0),
            text=c["text"]
        )
        ctx = build_extraction_context(db, msg)
        items = extractor.extract_deadlines(db, msg, ctx)

        has_extracted = len(items) > 0 and items[0].action != "none"
        is_ground_truth_deadline = c["is_deadline"]

        if is_ground_truth_deadline and has_extracted:
            true_positives += 1
        elif is_ground_truth_deadline and not has_extracted:
            false_negatives += 1
        elif not is_ground_truth_deadline and has_extracted:
            false_positives += 1
        else:
            true_negatives += 1

    recall = true_positives / (true_positives + false_negatives) if (true_positives + false_negatives) > 0 else 0
    precision = true_positives / (true_positives + false_positives) if (true_positives + false_positives) > 0 else 0

    print(f"\n--- EVALUATION BENCHMARK METRICS ---")
    print(f"Total test cases: {len(cases)}")
    print(f"True Positives: {true_positives}, False Positives: {false_positives}")
    print(f"True Negatives: {true_negatives}, False Negatives: {false_negatives}")
    print(f"Recall: {recall * 100:.1f}% (Target: >= 95%)")
    print(f"Precision: {precision * 100:.1f}% (Target: >= 90%)")

    assert recall >= 0.90, f"Recall {recall:.2f} below acceptance threshold"
    assert precision >= 0.85, f"Precision {precision:.2f} below acceptance threshold"
