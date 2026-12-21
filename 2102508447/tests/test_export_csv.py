"""CSV export of expenses: own data only, safe to open in a spreadsheet."""
import csv
import io
from datetime import date

import pytest
from sqlalchemy import select

from app.models import User
from app.periods import today_for
from app.services import expenses
from tests.helpers import sign_up


def uid(db, email="a@example.com"):
    return db.scalars(select(User).where(User.email == email)).one().id


def add(db, u, amount=12345, merchant="Cafe", note=None, category="Dining", kind="want", day=None):
    return expenses.add_expense(db, u, amount_paise=amount, category=category, kind=kind,
                                spent_on=day or today_for(), merchant=merchant, note=note, kind_reason="why")


def parse(resp):
    text = resp.content.decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(text)))


def test_requires_login(client):
    assert client.get("/history/export.csv", follow_redirects=False).status_code == 303
    assert client.get("/settings/export.csv", follow_redirects=False).status_code == 303


def test_exports_own_rows_with_numeric_rupees_and_headers(client, db):
    sign_up(client)
    add(db, uid(db), amount=12345, merchant="Cafe, Koramangala", note='said "hi"')
    r = client.get("/settings/export.csv")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"] and ".csv" in r.headers["content-disposition"]
    rows = parse(r)
    assert rows[0].keys() >= {"date", "amount_rupees", "category", "kind", "merchant", "note", "reason", "source"}
    assert rows[0]["amount_rupees"] == "123.45" and rows[0]["merchant"] == "Cafe, Koramangala"
    assert rows[0]["note"] == 'said "hi"' and rows[0]["date"] == today_for().isoformat()


def test_excel_friendly_bom(client, db):
    sign_up(client)
    add(db, uid(db))
    assert client.get("/settings/export.csv").content.startswith(b"\xef\xbb\xbf")


@pytest.mark.parametrize("evil", ["=HYPERLINK(\"http://evil\")", "+1+1", "-2+3", "@SUM(A1)", "\t=1", "\r=1"])
def test_formula_cells_are_defused(client, db, evil):
    sign_up(client)
    add(db, uid(db), merchant=evil, note=evil)
    row = parse(client.get("/settings/export.csv"))[0]
    for cell in (row["merchant"], row["note"]):
        assert cell[0] == "'" and cell[1:] in (evil, evil.strip())      # the merchant is trimmed when stored


def test_never_includes_another_users_rows(client, db):
    from fastapi.testclient import TestClient
    sign_up(client, "a@example.com")
    add(db, uid(db), merchant="Mine")
    other = TestClient(client.app)
    sign_up(other, "b@example.com")
    add(db, uid(db, "b@example.com"), merchant="TheirSecret", amount=99999900)
    body = client.get("/settings/export.csv").text + client.get("/history/export.csv?month=all").text
    assert "Mine" in body and "TheirSecret" not in body and "999999" not in body


def test_history_export_follows_the_filters(client, db):
    sign_up(client)
    u = uid(db)
    add(db, u, merchant="Zomato", category="Dining", kind="want")
    add(db, u, merchant="Rent", category="Rent", kind="need", amount=1200000)
    rows = parse(client.get("/history/export.csv?month=all&category=Rent"))
    assert [r["merchant"] for r in rows] == ["Rent"]
    rows = parse(client.get("/history/export.csv?month=all&q=zom"))
    assert [r["merchant"] for r in rows] == ["Zomato"]
    rows = parse(client.get("/history/export.csv?month=all&kind=need"))
    assert [r["merchant"] for r in rows] == ["Rent"]


def test_bad_period_is_a_clean_400(client):
    sign_up(client)
    assert client.get("/history/export.csv?month=abc").status_code == 400


def test_empty_account_still_gives_a_valid_file(client):
    sign_up(client)
    r = client.get("/settings/export.csv")
    assert r.status_code == 200 and r.text.lstrip("﻿").startswith("date,")


def test_oldest_first_so_it_reads_like_a_ledger(client, db):
    sign_up(client)
    u = uid(db)
    add(db, u, merchant="Later", day=date(2026, 11, 9))
    add(db, u, merchant="Earlier", day=date(2026, 11, 2))
    assert [r["merchant"] for r in parse(client.get("/settings/export.csv"))] == ["Earlier", "Later"]


def test_pages_link_to_the_export(client):
    sign_up(client)
    assert "/settings/export.csv" in client.get("/settings").text
    assert "/history/export.csv" in client.get("/history").text
