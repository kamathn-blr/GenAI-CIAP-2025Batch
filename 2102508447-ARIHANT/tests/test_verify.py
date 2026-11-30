from datetime import date

from app.coach.verify import find_ungrounded
from app.services import expenses, profile
from app.services.summary import month_summary

TODAY = date(2026, 11, 7)


def summary_result(db, uid):
    profile.save_profile(db, uid)
    profile.set_budget(db, uid, "2026-11", 3000000, {"Dining": 500000}, today=TODAY)
    for cat, kind, paise in [("Rent", "need", 1000000), ("Dining", "want", 410000),
                             ("Shopping", "want", 510000)]:
        expenses.add_expense(db, uid, amount_paise=paise, category=cat, kind=kind,
                             spent_on=date(2026, 11, 3))
    return [{"name": "get_month_summary", "args": {},
             "result": month_summary(db, uid, "2026-11", TODAY).as_dict()}]


def test_matching_figures_pass(db, make_user):
    tr = summary_result(db, make_user().id)  # spent 19,200 = 64%, 10,800 left, 24 days
    reply = "You've spent ₹19,200 (64.0%), ₹10,800 left for the next 24 days."
    assert find_ungrounded(reply, tr, "how am I doing?") == []


def test_invented_rupee_amount_is_flagged(db, make_user):
    tr = summary_result(db, make_user().id)
    assert find_ungrounded("You've spent ₹25,000 so far.", tr, "hi") == ["₹25,000"]


def test_user_typed_amounts_are_allowed():
    assert find_ungrounded("Logged ₹450 for lunch.", [], "450 on lunch") == []
    assert find_ungrounded("Logged ₹1,500.", [], "headphones 1.5k") == []


def test_indian_grouping_plain_digits_and_rs_prefix_are_equivalent(db, make_user):
    tr = summary_result(db, make_user().id)
    assert find_ungrounded("Spent ₹19200 and Rs. 10,800 left", tr, "") == []


def test_percentages_and_days_are_checked(db, make_user):
    tr = summary_result(db, make_user().id)
    assert find_ungrounded("That is 64% of your budget", tr, "") == []
    assert find_ungrounded("That is 90% of your budget", tr, "") == ["90%"]
    assert find_ungrounded("24 days left", tr, "") == []
    assert find_ungrounded("only 9 days left", tr, "") == ["9 days"]


def test_whole_rupee_rounding_either_way_is_accepted():
    tr = [{"name": "x", "args": {}, "result": {"amount_paise": 45050}}]
    assert find_ungrounded("about ₹451", tr, "") == []
    assert find_ungrounded("about ₹450", tr, "") == []
    assert find_ungrounded("about ₹452", tr, "") == ["₹452"]


def test_derived_sums_the_model_made_up_are_flagged(db, make_user):
    tr = summary_result(db, make_user().id)
    assert find_ungrounded("Rent and dining together are ₹14,100.", tr, "") == ["₹14,100"]


def test_figures_in_fresh_context_are_allowed():
    ctx = {"this_period": {"remaining_paise": 1080000, "remaining": "₹10,800"}}
    assert find_ungrounded("You have ₹10,800 left.", [], "hi", ctx) == []


def test_no_data_and_no_numbers_is_clean_but_numbers_are_flagged():
    assert find_ungrounded("Tell me your income and I'll help.", [], "how am I doing?") == []
    assert find_ungrounded("You've spent ₹500 so far.", [], "how am I doing?") == ["₹500"]


def test_dates_and_ids_are_not_treated_as_figures():
    assert find_ungrounded("On 5 Nov, in 2026-11, entry #12.", [], "") == []


def test_zero_rupees_is_always_fine():
    assert find_ungrounded("You've spent ₹0 so far.", [], "") == []


# ---------------- invented phone numbers (a made-up crisis helpline is dangerous)

def test_phone_numbers_the_coach_was_not_given_are_flagged():
    from app.coach.verify import find_ungrounded
    bad = find_ungrounded("Call the helpline at 1800-599-0019 any time.", [], "I feel hopeless", {})
    assert bad and "1800-599-0019" in bad[0]
    assert find_ungrounded("Call +91 98765 43210.", [], "hi", {})


def test_dates_and_amounts_are_not_mistaken_for_phone_numbers():
    from app.coach.verify import find_ungrounded
    ctx = {"this_period": {"spent": "₹12,34,567", "period_start": "2026-11-01"}}
    assert find_ungrounded("Since 2026-11-01 you spent ₹12,34,567.", [], "hi", ctx) == []


def test_a_number_the_user_typed_may_be_repeated_back():
    from app.coach.verify import find_ungrounded
    assert find_ungrounded("You asked about 9876543210.", [], "my number is 9876543210", {}) == []
