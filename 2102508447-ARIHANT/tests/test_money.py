from decimal import Decimal

import pytest

from app.money import format_inr, parse_amount_text, to_paise


def test_format_inr_uses_indian_grouping():
    assert format_inr(15000000) == "₹1,50,000"


def test_format_inr_drops_zero_decimals():
    assert format_inr(45000) == "₹450"


def test_format_inr_keeps_paise():
    assert format_inr(45050) == "₹450.50"
    assert format_inr(5) == "₹0.05"


def test_format_inr_zero_and_negative():
    assert format_inr(0) == "₹0"
    assert format_inr(-45000) == "-₹450"


def test_to_paise_handles_strings_ints_floats_decimals():
    assert to_paise("450.50") == 45050
    assert to_paise(450) == 45000
    assert to_paise(0.3) == 30
    assert to_paise(Decimal("1.005")) == 101  # half a paisa rounds up


@pytest.mark.parametrize(
    "text,expected",
    [
        ("450 on lunch", 45000),
        ("₹2,000 rent top-up", 200000),
        ("rs 1.5k", 150000),
        ("Rs. 450", 45000),
        ("1,50,000", 15000000),
        ("2 lakh bonus", 20000000),
        ("lunch 450.50", 45050),
    ],
)
def test_parse_amount_text_understands_indian_formats(text, expected):
    assert parse_amount_text(text) == expected


def test_parse_amount_text_returns_none_without_a_number():
    assert parse_amount_text("lunch with friends") is None


@pytest.mark.parametrize("text", ["0", "-450", "₹2,00,00,001", "5 crore"])
def test_parse_amount_text_rejects_zero_negative_and_absurd(text):
    with pytest.raises(ValueError):
        parse_amount_text(text)


def test_parse_amount_text_accepts_exactly_one_crore():
    assert parse_amount_text("₹1,00,00,000") == 1_00_00_000 * 100
