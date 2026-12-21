from pathlib import Path

from fastapi.templating import Jinja2Templates

from app.money import format_inr

templates = Jinja2Templates(directory=str(Path(__file__).parent / "templates"))
from app.chatfmt import render_chat  # noqa: E402

from app.periods import period_label  # noqa: E402

templates.env.filters["inr"] = format_inr
templates.env.filters["period_label"] = period_label
templates.env.filters["chat_md"] = render_chat


STATIC_DIR = Path(__file__).parent / "static"
_hashes: dict[str, tuple[float, str]] = {}


def asset(name: str) -> str:
    """'/static/app.css?v=ab12cd34': the hash changes whenever the file does, so a deploy is never
    shadowed by a browser's cached copy. A missing file just gives the plain URL."""
    import hashlib
    path = STATIC_DIR / name
    try:
        mtime = path.stat().st_mtime
        cached = _hashes.get(name)
        if cached is None or cached[0] != mtime:
            cached = (mtime, hashlib.sha256(path.read_bytes()).hexdigest()[:8])
            _hashes[name] = cached
        return f"/static/{name}?v={cached[1]}"
    except OSError:
        return f"/static/{name}"


templates.env.globals["asset"] = asset
