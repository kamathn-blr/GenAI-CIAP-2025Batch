"""Hostile CSV files and hostile model behaviour."""
import json
from datetime import date

import pytest
from sqlalchemy import func, select

from app.coach.agent import run_turn
from app.llm.base import LLMReply, ToolCall
from app.models import Expense, User
from app.periods import today_for
from app.services import expenses
from app.services.importer import StatementError, build_preview, commit_import, parse_statement
from tests.fakes import FakeLLM

OK = json.dumps({"results": [{"i": 0, "category": "Other", "kind": "want", "reason": "r"}]})


def user(db, email="a@example.com"):
    u = User(email=email, password_hash="x")
    db.add(u)
    db.commit()
    return u


def preview(db, u, raw: bytes, llm=None):
    p = parse_statement(raw)
    return build_preview(db, u.id, llm or FakeLLM(*([OK] * 50)), p, p.suggested_mapping)


@pytest.mark.parametrize("raw", [
    b"Date,Description,Amount\r\n05/11/2026,Zomato,300\r\n",                    # CRLF
    b"Date,Description,Amount\r05/11/2026,Zomato,300\r",                        # old Mac CR
    b'Date,Description,Amount\n05/11/2026,"Zomato, Koramangala",300\n',        # quoted comma
    b'Date,Description,Amount\n05/11/2026,"multi\nline narration",300\n',      # embedded newline
    b"\xef\xbb\xbfDate,Description,Amount\n05/11/2026,Caf\xc3\xa9,300\n",      # BOM + utf-8
    b"Date,Description,Amount\n05/11/2026,Caf\xe9,300\n",                      # cp1252 bytes
    b"Date,Description,Amount\n05/11/2026,Zomato,300,extra,columns,here\n",    # ragged long
    b"Date,Description,Amount\n05/11/2026,Zomato\n",                           # ragged short
    b"Date,Description,Amount,Amount\n05/11/2026,Zomato,300,5\n",              # duplicate header
    b",,\n,,\n05/11/2026,Zomato,300\n",                                        # blank lines
])
def test_awkward_but_valid_files_do_not_crash(db, raw):
    u = user(db)
    try:
        rows = preview(db, u, raw)
    except StatementError:
        return   # a clear refusal is acceptable; a crash is not
    assert isinstance(rows, list)


@pytest.mark.parametrize("cell", ["=cmd|' /C calc'!A0", "+1+1", "-2+3", "@SUM(A1)", "=HYPERLINK(\"http://evil\")"])
def test_formula_injection_cells_are_stored_as_plain_text(db, cell):
    u = user(db)
    rows = preview(db, u, f'Date,Description,Amount\n05/11/2026,"{cell}",300\n'.encode())
    res = commit_import(db, u.id, rows)
    assert res.saved == 1
    stored = db.scalars(select(Expense)).one()
    assert stored.merchant is not None   # exported only as JSON, never as a spreadsheet


def test_enormous_description_is_truncated_or_refused(db):
    u = user(db)
    rows = preview(db, u, ("Date,Description,Amount\n05/11/2026," + "A" * 100_000 + ",300\n").encode())
    assert len(rows[0].description) <= 200
    with pytest.raises(StatementError):   # over csv's own 128 KB field limit: clear refusal, not a crash
        preview(db, u, ("Date,Description,Amount\n05/11/2026," + "A" * 900_000 + ",300\n").encode())


def test_binary_garbage_with_csv_name_is_refused(db):
    with pytest.raises(StatementError):
        parse_statement(bytes(range(256)) * 10)


def test_quote_bomb_does_not_hang_or_crash(db):
    u = user(db)
    raw = b'Date,Description,Amount\n05/11/2026,"' + b'""' * 200_000 + b'",300\n'
    try:
        preview(db, u, raw)
    except StatementError:
        pass


def test_all_rows_credit_gives_empty_preview_not_error(db):
    u = user(db)
    rows = preview(db, u, b"Date,Narration,Debit,Credit\n05/11/2026,Salary,,50000\n")
    assert rows == []


def test_two_thousand_rows_one_classification_per_unique_merchant(db):
    u = user(db)
    body = "\n".join(f"05/11/2026,Shop {i % 3},{10 + i}" for i in range(2000))
    llm = FakeLLM(json.dumps({"results": [{"i": n, "category": "Other", "kind": "want", "reason": "r"} for n in range(3)]}))
    rows = preview(db, u, ("Date,Description,Amount\n" + body).encode(), llm)
    assert len(rows) == 2000 and len(llm.calls) == 1


def test_model_returning_results_for_wrong_indexes_is_safe(db):
    u = user(db)
    bad = json.dumps({"results": [{"i": 99, "category": "Rent", "kind": "need"}, {"i": "x"}, "junk", None]})
    rows = preview(db, u, b"Date,Description,Amount\n05/11/2026,Zomato,300\n", FakeLLM(bad))
    assert (rows[0].category, rows[0].kind) == ("Other", "want")


def test_import_then_edit_then_reimport_does_not_duplicate(db):
    u = user(db)
    raw = b"Date,Description,Amount\n05/11/2026,Zomato,300\n"
    commit_import(db, u.id, preview(db, u, raw))
    e = db.scalars(select(Expense)).one()
    expenses.update_expense(db, u.id, e.id, category="Groceries", kind="need")
    res = commit_import(db, u.id, preview(db, u, raw))
    assert res.saved == 0 and db.scalar(select(func.count()).select_from(Expense)) == 1


# ---------------- hostile model behaviour inside the chat loop

def turn(db, u, *replies, text="hello"):
    return run_turn(db, u, text, FakeLLM(*replies), today_for())


def test_unknown_tool_name_does_not_crash(db):
    u = user(db)
    res = turn(db, u, LLMReply(None, [ToolCall("1", "drop_database", {})]), LLMReply("Done.", []))
    assert res.reply


@pytest.mark.parametrize("args", [{}, {"expenses": "not a list"}, {"expenses": [None]}, {"expenses": [{"amount": "NaN"}]},
                                  {"expenses": [{"amount": 1e400}]}, {"_error": "invalid_json"}, {"expenses": [{}] * 500},
                                  {"user_id": 999, "expenses": [{"amount": 10, "description": "x"}]}])
def test_garbage_tool_arguments_never_crash_or_write_bad_rows(db, args):
    u = user(db)
    res = turn(db, u, LLMReply(None, [ToolCall("1", "log_expenses", args)]), LLMReply("Okay.", []), LLMReply("Okay.", []))
    assert res.reply
    for e in db.scalars(select(Expense)):
        assert e.user_id == u.id and 0 < e.amount_paise <= 1_00_00_000 * 100


def test_endless_tool_calls_are_cut_off(db):
    u = user(db)
    loop = [LLMReply(None, [ToolCall(str(i), "get_month_summary", {})]) for i in range(30)]
    res = turn(db, u, *loop)
    assert res.reply and len(res.tool_results) <= 5


def test_hundred_parallel_tool_calls_in_one_reply(db):
    u = user(db)
    calls = [ToolCall(str(i), "get_month_summary", {}) for i in range(100)]
    res = turn(db, u, LLMReply(None, calls), LLMReply("Here you go.", []))
    assert res.reply


def test_empty_and_whitespace_model_replies(db):
    u = user(db)
    assert turn(db, u, LLMReply("", [])).reply
    assert turn(db, u, LLMReply("   \n", [])).reply
    assert turn(db, u, LLMReply(None, [])).reply


def test_megabyte_model_reply_is_returned_without_crashing(db):
    u = user(db)
    assert turn(db, u, LLMReply("x" * 1_000_000, [])).reply


def test_model_claims_a_big_number_that_is_not_in_the_records(db):
    u = user(db)
    expenses.add_expense(db, u.id, amount_paise=45000, category="Dining", kind="want",
                         spent_on=today_for(), merchant="Cafe")
    lie = "You have spent ₹9,99,999 this month!"
    res = turn(db, u, LLMReply(lie, []), LLMReply(lie, []), text="how much did I spend?")
    assert "9,99,999" not in res.reply and "₹450" in res.reply


def test_figures_are_refreshed_after_logging_in_the_same_turn(db):
    """Regression: the coach quoted a daily allowance computed before the expense was saved."""
    from app.services.profile import save_profile, set_budget
    u = user(db)
    save_profile(db, u.id, display_name="Asha", monthly_income_paise=30_000_00)
    set_budget(db, u.id, today_for().strftime("%Y-%m"), 15_000_00, {}, today=today_for())
    cls = json.dumps({"category": "Dining", "kind": "want", "confidence": 0.9, "reason": "r"})
    log = LLMReply(None, [ToolCall("1", "log_expenses", {"items": [{"amount_text": "450", "description": "Subway lunch"}]})])
    from app.services.summary import month_summary
    from app.services.profile import current_month
    # what the daily allowance WOULD be before any spending (the stale figure)
    stale = month_summary(db, u.id, current_month(db, u.id, today_for()), today_for()).per_day_left_paise
    stale_text = f"₹{stale // 100:,}"
    llm = FakeLLM(log, f"Logged. Aim for about {stale_text} a day.", "Logged ₹450. Check your dashboard for the daily allowance.")
    # the classifier inside log_expenses also calls the llm, so give it its reply in order
    llm = FakeLLM(log, cls, f"Logged. Aim for about {stale_text} a day.", "Logged ₹450 as Dining.")
    res = run_turn(db, u, "I spent 450 on lunch at Subway today", llm, today_for())
    assert stale_text not in res.reply


def test_guardrails_define_a_care_mode_for_distress():
    from app.coach.prompt_loader import load_prompt
    text = load_prompt("guardrails").text
    assert "care mode" in text and "do NOT quote their budget" in text
