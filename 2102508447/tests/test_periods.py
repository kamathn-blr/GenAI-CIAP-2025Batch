from datetime import date

from app.periods import month_for, month_range


def test_calendar_month_range():
    assert month_range("2026-11", 1) == (date(2026, 11, 1), date(2026, 12, 1))


def test_salary_month_range_starting_25th():
    assert month_range("2026-11", 25) == (date(2026, 11, 25), date(2026, 12, 25))


def test_start_day_is_clamped_to_short_months():
    assert month_range("2026-02", 31) == (date(2026, 2, 28), date(2026, 3, 31))


def test_december_rolls_into_next_year():
    assert month_range("2026-12", 1) == (date(2026, 12, 1), date(2027, 1, 1))


def test_month_for_before_and_after_start_day():
    assert month_for(date(2026, 12, 10), 25) == "2026-11"
    assert month_for(date(2026, 12, 25), 25) == "2026-12"
    assert month_for(date(2026, 12, 24), 25) == "2026-11"


def test_month_for_with_clamped_start_day():
    assert month_for(date(2026, 2, 28), 31) == "2026-02"
    assert month_for(date(2026, 2, 27), 31) == "2026-01"
    assert month_for(date(2026, 3, 5), 31) == "2026-02"


def test_month_for_leap_day_and_january_rollback():
    assert month_for(date(2028, 2, 29), 1) == "2028-02"
    assert month_for(date(2027, 1, 3), 15) == "2026-12"


# ---- human-readable period names (nobody reads "2026-11")
def test_period_label_for_a_calendar_month():
    from app.periods import period_label
    assert period_label("2026-11", 1) == "November 2026"
    assert period_label("2027-01", 1) == "January 2027"


def test_period_label_for_a_mid_month_start_shows_the_real_dates():
    from app.periods import period_label
    assert period_label("2026-11", 15) == "15 Nov – 14 Dec 2026"
    assert period_label("2026-12", 15) == "15 Dec 2026 – 14 Jan 2027"
    assert period_label("2026-02", 28) == "28 Feb – 27 Mar 2026"


def test_period_label_survives_garbage():
    from app.periods import period_label
    assert period_label("nonsense", 1) == "nonsense" and period_label("", 1) == ""


def test_recent_periods_lists_labelled_options_newest_first():
    from datetime import date
    from app.periods import recent_periods
    opts = recent_periods(date(2026, 11, 7), 1, count=3)
    assert opts == [("2026-11", "November 2026"), ("2026-10", "October 2026"), ("2026-09", "September 2026")]
    assert recent_periods(date(2027, 1, 3), 1, count=2) == [("2027-01", "January 2027"), ("2026-12", "December 2026")]
