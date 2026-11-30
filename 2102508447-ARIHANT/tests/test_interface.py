"""The look-and-feel layer: error pages, the day strip, and what the page is allowed to load."""
from datetime import date

from sqlalchemy import select

from app.models import User
from app.periods import today_for
from app.services import expenses, profile
from tests.helpers import sign_up

HTML = {"accept": "text/html"}


def test_404_is_a_friendly_page_for_browsers_and_json_for_scripts(client):
    page = client.get("/definitely-not-here", headers=HTML)
    assert page.status_code == 404 and "That page doesn’t exist" in page.text and "Traceback" not in page.text
    api = client.get("/definitely-not-here", headers={"accept": "application/json"})
    assert api.status_code == 404 and api.json() == {"detail": "Not Found"}


def test_404_page_keeps_the_signed_in_chrome(client):
    sign_up(client)
    page = client.get("/nope", headers=HTML).text
    assert "Back to chat" in page and "a@example.com" in page


def test_unexpected_errors_never_leak_details(client, monkeypatch):
    import app.routes.settings as s

    def boom(*a, **k):
        raise RuntimeError("secret internal detail xyz")
    from fastapi.testclient import TestClient
    quiet = TestClient(client.app, raise_server_exceptions=False)      # let the app's own handler answer
    sign_up(quiet)
    monkeypatch.setattr(s.account, "export_user_data", boom)
    r = quiet.get("/settings/export", headers=HTML)
    assert r.status_code == 500 and "secret internal detail" not in r.text and "Your data is safe" in r.text
    j = quiet.get("/settings/export", headers={"accept": "application/json"})
    assert j.status_code == 500 and "secret internal detail" not in j.text


def test_http_errors_from_routes_still_return_their_json(client):
    sign_up(client)
    r = client.post("/chat/send", json={"text": "   "})
    assert r.status_code == 400 and "detail" in r.json()


def test_dashboard_shows_the_day_strip_with_todays_marker_and_real_totals(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    today = today_for()
    profile.save_profile(db, uid, monthly_income_paise=50_000_00)
    profile.set_budget(db, uid, profile.current_month(db, uid, today), 30_000_00, {}, today=today)
    expenses.add_expense(db, uid, amount_paise=123_400, category="Dining", kind="want", spent_on=today, merchant="Cafe")
    page = client.get("/dashboard").text
    import re
    assert 'class="strip"' in page and re.search(r'class="day[^"]*today', page) and "₹1,234" in page
    assert "a day from today" in page and "chart.umd" not in page


def test_dashboard_strip_without_a_budget_says_what_to_do(client):
    sign_up(client)
    page = client.get("/dashboard").text
    assert "set a budget to see your daily allowance" in page


def test_strip_geometry_never_exceeds_the_box(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    today = today_for()
    expenses.add_expense(db, uid, amount_paise=99_000_000, category="Rent", kind="need", spent_on=today, merchant="Big")
    expenses.add_expense(db, uid, amount_paise=100, category="Dining", kind="want", spent_on=today, merchant="Tiny")
    page = client.get("/dashboard").text
    import re
    heights = [float(h) for h in re.findall(r'<i style="height:([\d.]+)%"', page)]
    assert heights and max(heights) <= 100


def test_page_policy_allows_fonts_but_no_third_party_scripts(client):
    csp = client.get("/login").headers["content-security-policy"]
    assert "fonts.googleapis.com" in csp and "fonts.gstatic.com" in csp
    assert "script-src 'self';" in csp and "cdnjs" not in csp


def test_logout_is_reachable_on_phones_from_settings(client):
    sign_up(client)
    assert 'action="/logout"' in client.get("/settings").text


def test_history_hides_a_note_that_just_repeats_the_merchant(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    expenses.add_expense(db, uid, amount_paise=1000, category="Dining", kind="want", spent_on=today_for(),
                         merchant="Same Text", note="Same Text")
    page = client.get("/history").text
    assert '<div class="muted">Same Text</div>' not in page and "Same Text" in page


def test_pages_say_november_2026_not_2026_11(client, db):
    sign_up(client)
    from app.periods import period_label
    from app.services.profile import current_month
    uid = db.scalars(select(User)).one().id
    name = period_label(current_month(db, uid), 1)
    for path in ("/dashboard", "/budget"):
        page = client.get(path).text
        assert name in page, path
        assert f"Period {current_month(db, uid)}" not in page and f"for {current_month(db, uid)}" not in page


def test_history_period_is_a_labelled_choice_with_all_time(client):
    sign_up(client)
    page = client.get("/history").text
    assert "All time" in page and "YYYY-MM" not in page


def test_bars_have_instant_tooltips_that_work_without_hover(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    expenses.add_expense(db, uid, amount_paise=123_400, category="Dining", kind="want", spent_on=today_for(), merchant="Cafe")
    page = client.get("/dashboard").text
    import re
    assert re.search(r'class="day[^"]*"[^>]*tabindex="0"[^>]*data-tip="[^"]*₹1,234', page)
    assert 'title="' not in page.split('class="strip"')[1].split("</section>")[0]      # no slow native tooltip


# ---------------- cache busting: a deploy must never leave people on old CSS or JS
def test_static_urls_carry_a_content_hash(client):
    import re
    page = client.get("/login").text
    assert re.search(r'/static/app\.css\?v=[0-9a-f]{8}"', page)
    sign_up(client)
    assert re.search(r'/static/chat\.js\?v=[0-9a-f]{8}"', client.get("/chat").text)
    assert re.search(r'/static/welcome\.js\?v=[0-9a-f]{8}"', client.get("/welcome").text)


def test_the_hash_matches_the_file_and_changes_with_it(tmp_path, monkeypatch):
    import hashlib
    from app import templating
    f = tmp_path / "x.css"
    f.write_text("a{color:red}")
    monkeypatch.setattr(templating, "STATIC_DIR", tmp_path)
    first = templating.asset("x.css")
    assert first == f"/static/x.css?v={hashlib.sha256(b'a{color:red}').hexdigest()[:8]}"
    f.write_text("a{color:blue}")
    import os, time
    os.utime(f, (time.time() + 5, time.time() + 5))      # a new modification time, as a deploy would give
    assert templating.asset("x.css") != first


def test_a_missing_file_does_not_break_page_rendering(monkeypatch, tmp_path):
    from app import templating
    monkeypatch.setattr(templating, "STATIC_DIR", tmp_path)
    assert templating.asset("nope.css") == "/static/nope.css"


def test_versioned_static_urls_are_still_served(client):
    import re
    url = re.search(r'/static/app\.css\?v=[0-9a-f]{8}', client.get("/login").text).group(0)
    r = client.get(url)
    assert r.status_code == 200 and "text/css" in r.headers["content-type"]


# ---------------- every control has an accessible name
def _unlabelled_controls(html: str) -> list[str]:
    from html.parser import HTMLParser

    class P(HTMLParser):
        def __init__(self):
            super().__init__()
            self.in_label = 0
            self.ids_for = set()
            self.found = []
            self.pending = []

        def handle_starttag(self, tag, attrs):
            a = dict(attrs)
            if tag == "label":
                self.in_label += 1
                if a.get("for"):
                    self.ids_for.add(a["for"])
            if tag in ("input", "select", "textarea") and a.get("type") not in ("hidden", "submit"):
                if not (self.in_label or a.get("aria-label") or a.get("aria-labelledby")):
                    self.pending.append((tag, a.get("name"), a.get("id")))

        def handle_endtag(self, tag):
            if tag == "label" and self.in_label:
                self.in_label -= 1

    p = P()
    p.feed(html)
    return [f"{t} name={n}" for t, n, i in p.pending if not (i and i in p.ids_for)]


def test_history_row_controls_have_accessible_names(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    expenses.add_expense(db, uid, amount_paise=1000, category="Dining", kind="want", spent_on=today_for(), merchant="Cafe")
    page = client.get("/history").text
    assert _unlabelled_controls(page) == []
    assert 'aria-label="Category for Cafe"' in page and 'aria-label="Kind for Cafe"' in page


def test_import_preview_row_controls_have_accessible_names(client):
    from app.deps import get_llm
    from app.main import app
    from tests.fakes import FakeLLM
    sign_up(client)
    app.dependency_overrides[get_llm] = lambda: FakeLLM('{"results":[{"i":0,"category":"Dining","kind":"want","reason":"r"}]}')
    page = client.post("/import/preview", files={"file": ("s.csv", b"Date,Description,Amount\n05/11/2026,Zomato,-300\n", "text/csv")}).text
    assert _unlabelled_controls(page) == []


def test_other_pages_have_no_unlabelled_controls(client):
    sign_up(client)
    for path in ("/chat", "/dashboard", "/import", "/budget", "/settings", "/welcome"):
        assert _unlabelled_controls(client.get(path).text) == [], path
    assert _unlabelled_controls(client.get("/login").text) == [] and _unlabelled_controls(client.get("/signup").text) == []


# ---------------- phones: no iOS zoom-on-focus, comfortable tap targets
def _css() -> str:
    from pathlib import Path
    return (Path(__file__).resolve().parent.parent / "app" / "static" / "app.css").read_text()


def test_form_controls_are_at_least_16px_so_iphones_do_not_zoom():
    import re
    css = _css()
    assert re.search(r"input,\s*select,\s*textarea\s*\{[^}]*font-size:\s*16px", css)
    assert not re.search(r"(?:^|\})\s*(?:td\s+)?(?:input|select|textarea)[^{]*\{[^}]*font-size:\s*1[0-5]px", css)


def test_small_links_and_buttons_get_44px_targets_on_phones():
    import re
    css = _css()
    block = re.search(r"@media \(max-width: 720px\), \(pointer: coarse\) \{(.*?)\n\}", css, re.S)
    assert block, "missing the touch-target block"
    body = block.group(1)
    for selector in ("button.link", "summary", ".page-head a", "button.primary", "button.quiet", ".chip"):
        assert selector in body, selector
    assert "min-height: 44px" in body


def test_viewport_meta_allows_zoom_for_accessibility(client):
    page = client.get("/login").text
    assert 'name="viewport" content="width=device-width, initial-scale=1"' in page
    assert "user-scalable=no" not in page and "maximum-scale" not in page


def test_bottom_tab_bar_items_can_shrink_so_320px_phones_do_not_overflow():
    import re
    css = _css()
    phone = re.search(r"@media \(max-width: 720px\), \(max-height: 480px\) and \(pointer: coarse\) \{(.*?)\n\}", css, re.S).group(1)
    assert re.search(r"\.sidebar a\.nav\s*\{[^}]*min-width:\s*0", phone), "nav items must be allowed to shrink"
    assert re.search(r"\.sidebar\s*\{[^}]*(overflow-x:\s*hidden|box-sizing)", css + phone) or "left: 0; right: 0" in phone


def test_hidden_bar_tooltips_take_no_layout_space():
    """An invisible-but-rendered tooltip near the right edge widens the whole page on a phone."""
    import re
    css = _css()
    rule = re.search(r"\.strip \.day::after\s*\{([^}]*)\}", css).group(1)
    assert "display: none" in rule
    assert re.search(r"\.strip \.day:hover::after,\s*\.strip \.day:focus::after(?:,\s*\.strip \.day\.active::after)?\s*\{[^}]*display:\s*block", css)
    assert re.search(r"\.strip \.day:nth-last-child\(-n\+\d+\)::after\s*\{[^}]*right:\s*0", css)


def test_no_button_is_nested_inside_a_link_anywhere(client):
    """A button inside a link is invalid HTML and gives keyboard users two stops for one action."""
    import re
    sign_up(client)
    pages = ["/chat", "/dashboard", "/history", "/import", "/budget", "/settings", "/welcome", "/login", "/signup"]
    for path in pages:
        html = client.get(path).text
        assert not re.search(r"<a\b[^>]*>(?:(?!</a>).)*<button", html, re.S), path
    assert not re.search(r"<a\b[^>]*>(?:(?!</a>).)*<button", client.get("/nope", headers={"accept": "text/html"}).text, re.S)


def test_sidebar_scrolls_and_compacts_on_short_screens_such_as_phones_in_landscape():
    import re
    css = _css()
    assert re.search(r"\.sidebar\s*\{[^}]*overflow-y:\s*auto", css), "a tall sidebar must scroll, or Log out is unreachable"
    short = re.search(r"@media \(max-height: 520px\) and \(min-width: 721px\) and \(pointer: fine\) \{(.*?)\n\}", css, re.S)
    assert short, "missing the short desktop-window block"
    assert ".sidebar a.nav" in short.group(1) and ".brand" in short.group(1)


def test_chat_keeps_a_usable_height_and_the_page_can_scroll_around_it():
    import re
    css = _css()
    assert re.search(r"\.chat\s*\{[^}]*min-height:\s*2\d\dpx", css)
    assert re.search(r"\.content:has\(\.chat\)\s*\{[^}]*overflow-y:\s*auto", css)


def test_short_touch_screens_such_as_a_phone_in_landscape_get_the_bottom_tab_bar():
    import re
    css = _css()
    block = re.search(r"@media \(max-width: 720px\), \(max-height: 480px\) and \(pointer: coarse\) \{(.*?)\n\}", css, re.S)
    assert block and "position: fixed" in block.group(1) and ".sidebar .brand, .logout { display: none; }" in block.group(1)


def test_history_uses_stacked_cards_on_tablets_too_because_the_sidebar_leaves_little_room():
    import re
    css = _css()
    block = re.search(r"@media \(max-width: 960px\) \{([^@]*?table\.stack[^@]*?)\n\}", css, re.S)
    assert block and "display: block" in block.group(1) and "attr(data-label)" in block.group(1)


def test_pages_declare_a_theme_colour_and_an_icon(client):
    import re
    for path in ("/login", "/signup"):
        page = client.get(path).text
        assert re.search(r'<meta name="theme-color" content="#[0-9a-fA-F]{6}"', page), path
        assert re.search(r'<link rel="icon" href="(data:image/svg\+xml|/static/)', page), path


def test_the_icon_needs_no_extra_request_and_is_allowed_by_the_content_policy(client):
    csp = client.get("/login").headers["content-security-policy"]
    assert "img-src 'self' data:" in csp


def test_strip_can_be_scrubbed_with_a_finger(client):
    import re
    from pathlib import Path
    sign_up(client)
    page = client.get("/dashboard").text
    assert re.search(r'/static/strip\.js\?v=[0-9a-f]{8}"', page)
    js = (Path(__file__).resolve().parent.parent / "app" / "static" / "strip.js").read_text()
    assert "pointermove" in js and "pointerdown" in js and "classList.toggle('active'" in js
    css = _css()
    assert re.search(r"\.strip\s*\{[^}]*touch-action:\s*pan-y", css), "vertical scrolling must still work over the strip"
    assert re.search(r"\.strip \.day\.active::after", css)


# ---------------- an honest dashboard when the budget is already spent
def _budgeted(client, db, limit_rupees, spend_rupees):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    today = today_for()
    profile.save_profile(db, uid, monthly_income_paise=50_000_00)
    profile.set_budget(db, uid, profile.current_month(db, uid, today), limit_rupees * 100, {}, today=today)
    if spend_rupees:
        expenses.add_expense(db, uid, amount_paise=spend_rupees * 100, category="Dining", kind="want",
                             spent_on=today, merchant="Big night")
    import re
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", client.get("/dashboard").text))


def test_over_budget_says_so_instead_of_a_zero_a_day_allowance(client, db):
    text = _budgeted(client, db, 1000, 1300)
    assert "You are over budget by" in text and "₹300" in text
    assert "to stay inside your budget" not in text and "a day" not in text.split("Your month")[0]
    assert "300" in text and "over" in text.lower()
    assert "no daily allowance left" in text and "set a budget to see" not in text


def test_exactly_at_the_limit_is_not_called_over(client, db):
    text = _budgeted(client, db, 1000, 1000)
    assert "You have used your whole budget" in text and "over budget by" not in text


def test_under_budget_still_shows_the_daily_allowance(client, db):
    text = _budgeted(client, db, 30000, 500)
    assert "You can spend about" in text and "to stay inside your budget" in text and "over budget" not in text


def test_the_meter_row_says_over_not_a_negative_amount(client, db):
    text = _budgeted(client, db, 1000, 1300)
    assert "-₹" not in text and "₹300 over" in text


def test_the_over_budget_fact_is_not_repeated_in_a_warning_box(client, db):
    text = _budgeted(client, db, 1000, 1300)
    assert text.count("over budget by") == 1 and "over this period's budget" not in text and "Worth a look" not in text


def test_other_warnings_still_show_when_over_budget(client, db):
    sign_up(client)
    uid = db.scalars(select(User)).one().id
    today = today_for()
    profile.save_profile(db, uid, monthly_income_paise=50_000_00)
    profile.set_budget(db, uid, profile.current_month(db, uid, today), 1000 * 100, {"Dining": 500 * 100}, today=today)
    expenses.add_expense(db, uid, amount_paise=1300 * 100, category="Dining", kind="want", spent_on=today, merchant="Big night")
    import re
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", client.get("/dashboard").text))
    assert "Worth a look" in text and "Dining" in text


def test_on_phones_the_login_form_is_not_pushed_below_marketing_text():
    import re
    css = _css()
    block = re.search(r"@media \(max-width: 860px\) \{(.*?)\n\}", css, re.S).group(1)
    assert ".auth-side p { display: none; }" in block, "long copy must be hidden on small screens so the form is visible at once"
    assert re.search(r"\.auth-side\s*\{[^}]*padding:\s*\d+px", block)


def test_the_brand_stays_visible_on_the_phone_login_screen(client):
    import re
    css = _css()
    phone = re.search(r"@media \(max-width: 720px\), \(max-height: 480px\) and \(pointer: coarse\) \{(.*?)\n\}", css, re.S).group(1)
    assert ".sidebar .brand, .logout { display: none; }" in phone and "\n  .brand," not in phone, "only the sidebar brand may be hidden on phones"
    assert "grid-template-rows: auto 1fr" in re.search(r"@media \(max-width: 860px\) \{(.*?)\n\}", css, re.S).group(1)
    assert 'class="brand"' in client.get("/login").text
