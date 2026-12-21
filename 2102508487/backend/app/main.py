from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from fastapi import Depends, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response
from .analysis import analyze, github_files, quality, read_zip_bytes, read_zip_upload
from .auth import create_token, current_user, hash_password, verify_password
from .config import settings
from .database import db, now
from .documents import DOCUMENT_TYPES, answer, architecture, build_document, generate_llm, html_export, pdf_export
from .schemas import ChatInput, ChunkUploadInit, DocumentUpdate, GenerateInput, GitHubInput, LoginInput, RegisterInput


def public_user(user):
    return {"id": user["id"], "name": user["name"], "email": user["email"], "role": user.get("role", "user")}


def require_project(project_id: str, user):
    project = db.owned("projects", user["id"], project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    return project


def require_editable(user):
    if user.get("role") == "demo":
        raise HTTPException(403, "Demo projects are read-only")


def reserve_ai_usage(user, amount=1):
    today = datetime.now(timezone.utc).date().isoformat()
    usage_events = [x for x in db.list_owned("jobs", user["id"]) if x.get("job_type") == "ai_usage" and x.get("created_at", "")[:10] == today]
    if len(usage_events) + amount > settings.max_ai_requests_per_user:
        raise HTTPException(429, "Daily assistant and generation request limit reached")
    for _ in range(amount):
        event = {"id": db.new_id(), "project_id": "", "user_id": user["id"], "job_type": "ai_usage", "status": "completed", "progress_stage": "request_reserved", "created_at": now()}
        db.put("jobs", event, user["id"])


def create_project(files, user, name, source_type, repo_url=None, metadata=None):
    result = analyze(files)
    project = {"id": db.new_id(), "user_id": user["id"], "name": str(name).strip()[:120] or "Untitled project", "source_type": source_type, "repository_url": repo_url, "repository_metadata": metadata or {}, "status": "completed", "detected_languages": result["languages"], "total_files": result["file_count"], "total_functions": len(result["functions"]), "total_classes": len(result["classes"]), "analysis": result, "created_at": now(), "updated_at": now(), "is_demo": user.get("role") == "demo"}
    if len(json.dumps(project, ensure_ascii=False, separators=(",", ":")).encode("utf-8")) > 12_000_000:
        raise HTTPException(413, "Analysis results exceed the project storage limit. Try a smaller repository.")
    db.put("projects", project, user["id"])
    job = {"id": db.new_id(), "project_id": project["id"], "user_id": user["id"], "job_type": "repository_analysis", "status": "completed", "progress_stage": "analysis_complete", "error": None, "started_at": now(), "completed_at": now()}
    db.put("jobs", job, user["id"], project["id"])
    return project


def seed_demo():
    user = db.user_by_email("demo@documind.local")
    if user:
        user["role"] = "demo"
    else:
        user = {"id": "documind-demo", "name": "Faculty demo", "email": "demo@documind.local", "password_hash": hash_password("locked-demo-account"), "created_at": now(), "role": "demo"}
        db.create_user(user)
    existing = db.list_owned("projects", user["id"])
    if existing:
        project = existing[0]
        if "module_edges" not in project.get("analysis", {}):
            refreshed = analyze({file["path"]: file.get("preview", "") for file in project.get("analysis", {}).get("files", [])})
            project.update({"analysis": refreshed, "detected_languages": refreshed["languages"], "total_files": refreshed["file_count"], "total_functions": len(refreshed["functions"]), "total_classes": len(refreshed["classes"]), "updated_at": now()})
            db.put("projects", project, user["id"])
        return project
    files = {
        "app/main.py": "from fastapi import FastAPI\nfrom app.auth import require_user\nfrom app.database import SessionStore\nfrom app.routes import router\n\napp = FastAPI(title='Campus Library API')\napp.include_router(router)\n\n@app.get('/health')\ndef health():\n    return {'status': 'ok'}\n",
        "app/auth.py": "from fastapi import HTTPException\nfrom app.database import SessionStore\n\ndef require_user(token: str, store: SessionStore):\n    user = store.get_session(token)\n    if not user:\n        raise HTTPException(status_code=401, detail='Sign in required')\n    return user\n",
        "app/database.py": "from dataclasses import dataclass\n\n@dataclass\nclass Book:\n    id: str\n    title: str\n    author: str\n    available: bool = True\n\nclass SessionStore:\n    def __init__(self):\n        self.books: dict[str, Book] = {}\n        self.sessions: dict[str, str] = {}\n    def get_session(self, token: str):\n        return self.sessions.get(token)\n    def add_book(self, book: Book):\n        self.books[book.id] = book\n        return book\n",
        "app/routes.py": "from fastapi import APIRouter, Depends, HTTPException\nfrom pydantic import BaseModel, Field\nfrom app.auth import require_user\nfrom app.database import Book, SessionStore\n\nrouter = APIRouter(prefix='/api')\nstore = SessionStore()\n\nclass BookInput(BaseModel):\n    title: str = Field(min_length=1, max_length=200)\n    author: str = Field(min_length=1, max_length=120)\n\n@router.get('/books')\ndef list_books(user=Depends(require_user)):\n    return list(store.books.values())\n\n@router.post('/books', status_code=201)\ndef create_book(payload: BookInput, user=Depends(require_user)):\n    book = Book(id=str(len(store.books) + 1), title=payload.title, author=payload.author)\n    return store.add_book(book)\n\n@router.get('/books/{book_id}')\ndef get_book(book_id: str, user=Depends(require_user)):\n    book = store.books.get(book_id)\n    if not book:\n        raise HTTPException(status_code=404, detail='Book not found')\n    return book\n",
        "requirements.txt": "fastapi>=0.110\nuvicorn>=0.29\npydantic>=2.0\n",
        "pyproject.toml": "[project]\nname = 'campus-library-api'\nversion = '0.1.0'\ndescription = 'A small API for browsing and lending campus library books'\nrequires-python = '>=3.11'\n",
        "README.md": "# Campus Library API\n\nA small FastAPI service for browsing a campus library catalogue.\n\n## Run\n\nInstall dependencies and run `uvicorn app.main:app --reload`.\n",
    }
    project = create_project(files, user, "Campus Library API", "demo")
    for kind in sorted(DOCUMENT_TYPES):
        document = build_document(kind, project)
        document.update({"id": db.new_id(), "project_id": project["id"], "version": 1, "versions": [], "created_at": now(), "updated_at": now()})
        db.put("documents", document, user["id"], project["id"])
    return project


@asynccontextmanager
async def lifespan(_app):
    if settings.environment == "production" and (len(settings.jwt_secret_key) < 32 or settings.jwt_secret_key == "development-only-change-this-secret"):
        raise RuntimeError("Set a secure JWT_SECRET_KEY of at least 32 characters in production")
    if settings.environment == "production" and not settings.database_url.startswith(("postgres://", "postgresql://")):
        raise RuntimeError("Set DATABASE_URL to a Supabase or other PostgreSQL connection string before starting in production")
    yield


app = FastAPI(title="DocuMind AI API", version="1.0.0", description="Source-grounded repository documentation service", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in settings.cors_origins.split(",") if x.strip()], allow_credentials=True, allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"], allow_headers=["Authorization", "Content-Type"])


@app.get("/health")
def health():
    return {"status": "ok", "service": "documind-api"}


@app.get("/health/ready")
def ready():
    try:
        database = db.ping()
        return {"status": "ready", "database": database}
    except Exception as exc:
        raise HTTPException(503, "Database is unavailable") from exc


@app.get("/api/version")
def version():
    return {"name": "DocuMind AI API", "version": app.version, "environment": settings.environment}


@app.post("/api/auth/register")
def register(data: RegisterInput):
    email = data.email.lower()
    if db.user_by_email(email):
        raise HTTPException(409, "An account with this email already exists")
    user = {"id": db.new_id(), "name": data.name.strip(), "email": email, "password_hash": hash_password(data.password), "created_at": now(), "role": "user"}
    try:
        db.create_user(user)
    except Exception as exc:
        raise HTTPException(409, "An account with this email already exists") from exc
    return {"access_token": create_token(user["id"]), "token_type": "bearer", "user": public_user(user)}


@app.post("/api/auth/login")
def login(data: LoginInput):
    user = db.user_by_email(data.email.lower())
    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Email or password is incorrect")
    return {"access_token": create_token(user["id"]), "token_type": "bearer", "user": public_user(user)}


@app.post("/api/auth/logout")
def logout(_user=Depends(current_user)):
    return {"message": "Signed out. Remove the session token from this device."}


@app.get("/api/auth/me")
def me(user=Depends(current_user)):
    return public_user(user)


@app.post("/api/demo/access")
def demo_access():
    project = seed_demo()
    user = db.get_user(project["user_id"])
    if not user:
        raise HTTPException(503, "The demo workspace is unavailable. Try again in a moment.")
    return {"access_token": create_token(user["id"]), "token_type": "bearer", "user": public_user(user), "project_id": project["id"]}


def _finalize_zip_project(files: dict[str, str], filename: str, user: dict):
    """Create and persist an analyzed project from extracted ZIP files."""
    name = (filename or "Repository").removesuffix(".zip").removesuffix(".ZIP")
    project = create_project(files, user, name, "upload")
    return {"project": {k: v for k, v in project.items() if k != "analysis"}, "job": db.list_owned("jobs", user["id"], project["id"])[0]}


@app.post("/api/projects/upload")
async def upload_project(file: UploadFile = File(...), user=Depends(current_user)):
    require_editable(user)
    files = await read_zip_upload(file)
    return _finalize_zip_project(files, file.filename or "Repository", user)


@app.post("/api/projects/upload/init")
def init_chunked_upload(payload: ChunkUploadInit, user=Depends(current_user)):
    """Initialize a chunked ZIP upload session for archives larger than serverless body limits."""
    require_editable(user)
    if not payload.filename.lower().endswith(".zip"):
        raise HTTPException(415, "Upload a .zip repository archive")
    if payload.total_size > settings.max_upload_size:
        raise HTTPException(413, "Upload exceeds the configured size limit")
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    db.prune_stale_upload_chunks(cutoff)
    upload_id = db.new_id()
    manifest = {"id": upload_id, "project_id": "", "user_id": user["id"], "job_type": "chunked_upload", "status": "uploading", "filename": payload.filename, "total_size": payload.total_size, "total_chunks": payload.total_chunks, "created_at": now()}
    db.put("jobs", manifest, user["id"])
    return {"upload_id": upload_id}


@app.post("/api/projects/upload/chunk")
async def upload_project_chunk(upload_id: str, index: int, request: Request, user=Depends(current_user)):
    """Store one binary chunk belonging to an active chunked ZIP upload."""
    require_editable(user)
    manifest = db.owned("jobs", user["id"], upload_id)
    if not manifest or manifest.get("job_type") != "chunked_upload":
        raise HTTPException(404, "Upload session not found")
    if index < 0 or index >= manifest["total_chunks"]:
        raise HTTPException(400, "Invalid chunk index")
    body = await request.body()
    if len(body) > 3_500_000:
        raise HTTPException(413, "Chunk exceeds maximum size")
    db.put_upload_chunk(upload_id, user["id"], index, body)
    return {"ok": True, "index": index}


@app.post("/api/projects/upload/complete")
def complete_chunked_upload(upload_id: str, user=Depends(current_user)):
    """Assemble uploaded chunks, clean up temporary storage, and analyze the repository."""
    require_editable(user)
    manifest = db.owned("jobs", user["id"], upload_id)
    if not manifest or manifest.get("job_type") != "chunked_upload":
        raise HTTPException(404, "Upload session not found")
    try:
        rows = db.get_upload_chunks(upload_id, user["id"])
        if [idx for idx, _ in rows] != list(range(manifest["total_chunks"])):
            raise HTTPException(400, "Uploaded archive is incomplete. Please retry the upload.")
        raw = b"".join(chunk for _, chunk in rows)
        if len(raw) != manifest["total_size"]:
            raise HTTPException(400, "Uploaded archive size mismatch. Please retry the upload.")
        files = read_zip_bytes(manifest["filename"], raw)
        return _finalize_zip_project(files, manifest["filename"], user)
    finally:
        db.delete_upload_chunks(upload_id, user["id"])


@app.post("/api/projects/github")
async def import_github(payload: GitHubInput, user=Depends(current_user)):
    require_editable(user)
    files, metadata = await github_files(payload.url)
    project = create_project(files, user, payload.name or metadata["repository_url"].split("/")[-1], "github", metadata["repository_url"], metadata)
    return {"project": {k: v for k, v in project.items() if k != "analysis"}, "job": db.list_owned("jobs", user["id"], project["id"])[0]}


@app.get("/api/projects")
def list_projects(user=Depends(current_user)):
    return [{k: v for k, v in project.items() if k != "analysis"} for project in db.list_owned("projects", user["id"])]


@app.get("/api/projects/{project_id}")
def get_project(project_id: str, user=Depends(current_user)):
    return require_project(project_id, user)


@app.delete("/api/projects/{project_id}")
def delete_project(project_id: str, user=Depends(current_user)):
    require_editable(user)
    if not db.delete_project(project_id, user["id"]):
        raise HTTPException(404, "Project not found")
    return {"deleted": True}


@app.post("/api/projects/{project_id}/analyze")
def run_analysis(project_id: str, user=Depends(current_user)):
    project = require_project(project_id, user)
    require_editable(user)
    job = next(iter(db.list_owned("jobs", user["id"], project_id)), None)
    return {"analysis": project.get("analysis", {}), "job": job, "message": "Analysis reflects the repository snapshot captured at ingestion. Reimport the repository to analyze newer source."}


@app.get("/api/projects/{project_id}/analysis")
def get_analysis(project_id: str, user=Depends(current_user)):
    return require_project(project_id, user).get("analysis", {})


@app.get("/api/projects/{project_id}/structure")
def structure(project_id: str, user=Depends(current_user)):
    analysis = require_project(project_id, user).get("analysis", {})
    return {"files": [{"path": f["path"], "language": f["language"], "lines": f["lines"], "size": f["size"]} for f in analysis.get("files", [])]}


@app.post("/api/projects/{project_id}/generate")
async def generate_documents(project_id: str, payload: GenerateInput, user=Depends(current_user)):
    project = require_project(project_id, user)
    require_editable(user)
    kinds = [payload.document_type] if payload.document_type else sorted(DOCUMENT_TYPES)
    if any(kind not in DOCUMENT_TYPES for kind in kinds):
        raise HTTPException(422, "Unsupported document type")
    reserve_ai_usage(user, len(kinds))
    results = []
    for kind in kinds:
        generated = await generate_llm(project, kind)
        existing = next((d for d in db.list_owned("documents", user["id"], project_id) if d["type"] == kind), None)
        versions = existing.get("versions", []) if existing else []
        version = existing.get("version", 0) + 1 if existing else 1
        if existing:
            versions = versions + [{"version": existing["version"], "content": existing["content"], "created_at": existing["updated_at"]}]
        generated.update({"id": existing["id"] if existing else db.new_id(), "project_id": project_id, "version": version, "versions": versions[-20:], "created_at": existing["created_at"] if existing else now(), "updated_at": now()})
        db.put("documents", generated, user["id"], project_id)
        results.append(generated)
    return {"documents": results, "generation_mode": "openai" if settings.openai_api_key else "deterministic"}


@app.get("/api/projects/{project_id}/documents")
def list_documents(project_id: str, user=Depends(current_user)):
    require_project(project_id, user)
    return db.list_owned("documents", user["id"], project_id)


@app.get("/api/projects/{project_id}/documents/{document_id}")
def get_document(project_id: str, document_id: str, user=Depends(current_user)):
    require_project(project_id, user)
    document = db.owned("documents", user["id"], document_id)
    if not document or document.get("project_id") != project_id:
        raise HTTPException(404, "Document not found")
    return document


@app.put("/api/projects/{project_id}/documents/{document_id}")
def update_document(project_id: str, document_id: str, payload: DocumentUpdate, user=Depends(current_user)):
    require_editable(user)
    require_project(project_id, user)
    document = db.owned("documents", user["id"], document_id)
    if not document or document.get("project_id") != project_id:
        raise HTTPException(404, "Document not found")
    document["versions"] = (document.get("versions", []) + [{"version": document["version"], "content": document["content"], "created_at": document["updated_at"]}])[-20:]
    document["content"] = payload.content
    document["version"] += 1
    document["updated_at"] = now()
    db.put("documents", document, user["id"], project_id)
    return document


@app.post("/api/projects/{project_id}/documents/{document_id}/regenerate")
async def regenerate_document(project_id: str, document_id: str, user=Depends(current_user)):
    require_editable(user)
    project = require_project(project_id, user)
    document = db.owned("documents", user["id"], document_id)
    if not document or document.get("project_id") != project_id:
        raise HTTPException(404, "Document not found")
    reserve_ai_usage(user)
    generated = await generate_llm(project, document["type"])
    document["versions"] = (document.get("versions", []) + [{"version": document["version"], "content": document["content"], "created_at": document["updated_at"]}])[-20:]
    document.update({"content": generated["content"], "generation_mode": generated["generation_mode"], "source_references": generated["source_references"], "version": document["version"] + 1, "updated_at": now()})
    db.put("documents", document, user["id"], project_id)
    return document


@app.post("/api/projects/{project_id}/documents/{document_id}/restore/{version}")
def restore_document(project_id: str, document_id: str, version: int, user=Depends(current_user)):
    require_editable(user)
    require_project(project_id, user)
    document = db.owned("documents", user["id"], document_id)
    if not document or document.get("project_id") != project_id:
        raise HTTPException(404, "Document not found")
    snapshot = next((v for v in document.get("versions", []) if v["version"] == version), None)
    if not snapshot:
        raise HTTPException(404, "Version not found")
    document["versions"] = (document.get("versions", []) + [{"version": document["version"], "content": document["content"], "created_at": document["updated_at"]}])[-20:]
    document.update({"content": snapshot["content"], "version": document["version"] + 1, "updated_at": now()})
    db.put("documents", document, user["id"], project_id)
    return document


@app.post("/api/projects/{project_id}/chat")
async def chat(project_id: str, payload: ChatInput, user=Depends(current_user)):
    project = require_project(project_id, user)
    reserve_ai_usage(user)
    result = await answer(project, payload.question)
    item = {"id": db.new_id(), "project_id": project_id, "user_id": user["id"], "question": payload.question, **result, "created_at": now()}
    db.put("chats", item, user["id"], project_id)
    return item


@app.get("/api/projects/{project_id}/chat/history")
def chat_history(project_id: str, user=Depends(current_user)):
    require_project(project_id, user)
    chats = db.list_owned("chats", user["id"], project_id)
    return sorted(chats, key=lambda x: x.get("created_at", ""))


@app.get("/api/projects/{project_id}/architecture")
def get_architecture(project_id: str, user=Depends(current_user)):
    return architecture(require_project(project_id, user).get("analysis", {}))


@app.get("/api/projects/{project_id}/quality")
def get_quality(project_id: str, user=Depends(current_user)):
    return quality(require_project(project_id, user).get("analysis", {}))


@app.get("/api/projects/{project_id}/export/{format}")
def export(project_id: str, format: str, user=Depends(current_user)):
    require_project(project_id, user)
    docs = sorted(db.list_owned("documents", user["id"], project_id), key=lambda x: x["type"])
    if not docs:
        raise HTTPException(404, "Generate documentation before exporting")
    title = "Documentation package"
    content = "\n\n---\n\n".join(f"<!-- {d['title']} -->\n\n{d['content']}" for d in docs)
    safe = project_id[:8]
    if format == "markdown":
        return Response(content, media_type="text/markdown", headers={"Content-Disposition": f'attachment; filename="documind-{safe}.md"'})
    if format == "html":
        return HTMLResponse(html_export(title, content), headers={"Content-Disposition": f'attachment; filename="documind-{safe}.html"'})
    if format == "pdf":
        try:
            data = pdf_export(title, content)
        except ImportError as exc:
            raise HTTPException(501, "PDF export requires the ReportLab dependency") from exc
        return Response(data, media_type="application/pdf", headers={"Content-Disposition": f'attachment; filename="documind-{safe}.pdf"'})
    raise HTTPException(422, "Supported formats are markdown, html and pdf")


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str, user=Depends(current_user)):
    job = db.owned("jobs", user["id"], job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job
