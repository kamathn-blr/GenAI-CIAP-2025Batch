import pytest

from app.chatfmt import render_chat


def test_html_is_always_escaped():
    out = str(render_chat('<script>alert(1)</script> <img src=x onerror=alert(1)> & "q"'))
    assert "<script" not in out and "<img" not in out and "&lt;script&gt;" in out and "&amp;" in out


def test_bold_and_inline_code():
    assert "<strong>Dining</strong>" in str(render_chat("Logged **Dining** now"))
    assert "<code>x</code>" in str(render_chat("use `x` here"))


def test_bold_cannot_break_out_of_escaping():
    out = str(render_chat('**<b onclick="x()">hi</b>**'))
    assert "<b onclick" not in out and "&lt;b" in out


def test_bullets_and_numbers_become_lists():
    out = str(render_chat("Plan:\n- one\n- two\n\n1. first\n2. second"))
    assert out.count("<ul>") == 1 and out.count("<li>") == 4 and "<ol>" in out


def test_markdown_table():
    out = str(render_chat("| Item | Amount |\n|---|---|\n| Zomato | ₹900 |\n| Uber | ₹340 |"))
    assert "<table" in out and out.count("<tr>") == 3 and "<th>Item</th>" in out and "<td>₹900</td>" in out


def test_line_breaks_and_paragraphs():
    out = str(render_chat("one\ntwo\n\nthree"))
    assert "<br>" in out and out.count("<p>") == 2


def test_rupee_text_and_plain_numbers_are_untouched():
    assert "₹52,560" in str(render_chat("You have ₹52,560 left, 12.4% used."))


def test_links_are_not_made_clickable():
    out = str(render_chat("see [here](javascript:alert(1)) and https://evil.example"))
    assert "<a " not in out and "javascript:alert(1)" in out    # shown as inert text only


@pytest.mark.parametrize("text", ["", "   ", None])
def test_empty_input(text):
    assert str(render_chat(text)) == ""


def test_huge_input_is_bounded():
    assert len(str(render_chat("x" * 500_000))) < 300_000


def test_unbalanced_markers_do_not_crash():
    for t in ("**open", "`open", "| a |\n|", "- \n-", "***", "|||\n|---|"):
        render_chat(t)
