import logging
import time
from pathlib import Path
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.routes import api, auth, budget, chat, dashboard, developers, history, importer, onboarding, plans, sample, settings, whatsapp
from app.security import LoginRequired

_prod = get_settings().production
app = FastAPI(title="Expense Tracker Coach",
              docs_url=None if _prod else "/docs", redoc_url=None if _prod else "/redoc",
              openapi_url=None if _prod else "/openapi.json")

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; "
       "base-uri 'self'; form-action 'self'")


_req_log = logging.getLogger("app.request")


@app.middleware("http")
async def harden(request: Request, call_next):
    """Block cross-site writes and add browser security headers to every response."""
    if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        origin = request.headers.get("origin")
        if origin is not None and urlparse(origin).netloc != request.headers.get("host", ""):
            return JSONResponse({"detail": "Cross-site request blocked"}, status_code=403)
    rid = request.headers.get("x-vercel-id", "-")[-24:]
    started = time.monotonic()
    _req_log.info("start %s %s id=%s", request.method, request.url.path, rid)
    try:
        response = await call_next(request)
    except Exception:
        _req_log.exception("failed %s %s id=%s after %.1fs", request.method, request.url.path, rid,
                           time.monotonic() - started)
        raise
    _req_log.info("done %s %s %s %.1fs id=%s", request.method, request.url.path, response.status_code,
                  time.monotonic() - started, rid)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    response.headers.setdefault("Content-Security-Policy", CSP)
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    if not request.url.path.startswith("/static/"):     # pages and APIs hold private data: no cache, no back-button replay
        response.headers["Cache-Control"] = "no-store, max-age=0"
        response.headers["Pragma"] = "no-cache"
    if _prod:
        response.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
    return response
app.mount("/static", StaticFiles(directory=str(Path(__file__).parent / "static")), name="static")
app.include_router(api.router)
app.include_router(developers.router)
app.include_router(auth.router)
app.include_router(budget.router)
app.include_router(settings.router)
app.include_router(history.router)
app.include_router(dashboard.router)
app.include_router(chat.router)
app.include_router(plans.router)
app.include_router(importer.router)
app.include_router(onboarding.router)
app.include_router(sample.router)
app.include_router(whatsapp.router)


def _wants_html(request: Request) -> bool:
    return request.method == "GET" and "text/html" in request.headers.get("accept", "")


def _error_page(request: Request, code: int, heading: str, message: str):
    from app.security import user_from_request
    from app.templating import templates
    user = None
    gen = None
    try:
        gen = request.app.dependency_overrides.get(get_db, get_db)()    # same session source as the routes
        user = user_from_request(request, next(gen))
    except Exception:    # an error page must never fail because the database is down
        user = None
    finally:
        if gen is not None:
            gen.close()
    return templates.TemplateResponse(request, "error.html", {
        "user": user, "active": "", "code": code, "heading": heading, "message": message}, status_code=code)


@app.exception_handler(StarletteHTTPException)
async def _http_error(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404 and _wants_html(request):
        return _error_page(request, 404, "That page doesn’t exist", "The link may be old, or mistyped.")
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))


@app.exception_handler(Exception)
async def _server_error(request: Request, exc: Exception):
    _req_log.exception("unhandled %s %s", request.method, request.url.path)
    if _wants_html(request):
        return _error_page(request, 500, "Something went wrong on our side",
                           "Your data is safe. Try again in a moment.")
    return JSONResponse({"detail": "Something went wrong. Please try again."}, status_code=500)


@app.exception_handler(LoginRequired)
async def _login_required(request: Request, exc: LoginRequired):
    wants_json = "application/json" in request.headers.get("accept", "") or request.method != "GET"
    if wants_json:
        return JSONResponse({"detail": "Not authenticated"}, status_code=401)
    return RedirectResponse("/login", status_code=303)


@app.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {"status": "ok", "db": "ok"}
