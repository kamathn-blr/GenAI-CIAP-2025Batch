import ast
import io
import keyword
import re
import sys
import zipfile
from collections import Counter
from pathlib import PurePosixPath
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, UploadFile

from .config import settings

IGNORED_PARTS = {".git", "node_modules", "__pycache__", ".venv", "venv", "env", "dist", "build", ".next", "coverage", "vendor", "target", ".idea", ".vscode", "site-packages"}
SECRET_NAMES = {".env", "id_rsa", "id_ed25519", "credentials", "secrets.json", "service-account.json"}
SECRET_MARKERS = ("-----BEGIN PRIVATE KEY-----", "-----BEGIN RSA PRIVATE KEY-----", "AKIA", "ghp_")
TEXT_SUFFIXES = {".py", ".pyi", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".json", ".toml", ".yaml", ".yml", ".md", ".rst", ".txt", ".html", ".css", ".scss", ".sql", ".sh", ".bat", ".ps1", ".java", ".go", ".rs", ".rb", ".php", ".xml", ".ini", ".cfg", ".dockerfile", ".lock"}
LANGUAGES = {".py": "Python", ".pyi": "Python", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript", ".cjs": "JavaScript", ".ts": "TypeScript", ".tsx": "TypeScript", ".java": "Java", ".go": "Go", ".rs": "Rust", ".rb": "Ruby", ".php": "PHP", ".html": "HTML", ".css": "CSS", ".scss": "SCSS", ".sql": "SQL"}


def ignored(path: str) -> bool:
    parts = PurePosixPath(path).parts
    name = parts[-1].lower() if parts else ""
    if any(p.lower() in IGNORED_PARTS for p in parts):
        return True
    if name in SECRET_NAMES or name.startswith(".env.") and not name.endswith(".example"):
        return True
    if name.endswith((".pem", ".key", ".p12", ".pfx", ".crt", ".cer", ".db", ".sqlite", ".pyc")):
        return True
    return name not in {"dockerfile", "makefile"} and PurePosixPath(name).suffix.lower() not in TEXT_SUFFIXES


def _safe_archive_entries(raw: bytes) -> dict[str, str]:
    try:
        archive = zipfile.ZipFile(io.BytesIO(raw))
    except (zipfile.BadZipFile, OSError) as exc:
        raise HTTPException(400, "The uploaded file is not a valid ZIP archive") from exc
    infos = archive.infolist()
    if len(infos) > settings.max_files_per_project * 3:
        raise HTTPException(413, "Archive contains too many entries")
    total = 0
    files = {}
    for info in infos:
        name = info.filename.replace("\\", "/")
        path = PurePosixPath(name)
        mode = info.external_attr >> 16
        if path.is_absolute() or re.match(r"^[A-Za-z]:", name) or name.startswith("//") or ".." in path.parts or (mode & 0o170000) == 0o120000:
            raise HTTPException(400, "Archive contains an unsafe path")
        if info.is_dir() or ignored(name):
            continue
        total += info.file_size
        if total > settings.max_upload_size * 8 or info.file_size > settings.max_file_size:
            raise HTTPException(413, "Archive expands beyond the configured safety limits")
        if info.compress_size == 0 and info.file_size > 0 or info.compress_size and info.file_size / info.compress_size > 200:
            raise HTTPException(413, "Archive contains a suspiciously compressed file")
        if len(files) >= settings.max_files_per_project:
            raise HTTPException(413, "Archive exceeds the file limit")
        try:
            content = archive.read(info).decode("utf-8")
        except (UnicodeDecodeError, RuntimeError, zipfile.BadZipFile):
            continue
        if any(marker in content for marker in SECRET_MARKERS):
            continue
        if re.search(r"(?im)(?:api[_-]?key|secret|password|token)\s*[:=]\s*['\"][^'\"]{12,}['\"]", content):
            content = re.sub(r"(?im)((?:api[_-]?key|secret|password|token)\s*[:=]\s*['\"])[^'\"]+(['\"])", r"\1[REDACTED]\2", content)
        clean = "/".join(path.parts)
        files[clean] = content
    if not files:
        raise HTTPException(400, "No supported text source files were found")
    return files


def read_zip_bytes(filename: str, raw: bytes) -> dict[str, str]:
    """Validate ZIP filename/size and safely extract supported text files."""
    if not filename or not filename.lower().endswith(".zip"):
        raise HTTPException(415, "Upload a .zip repository archive")
    if len(raw) > settings.max_upload_size:
        raise HTTPException(413, "Upload exceeds the configured size limit")
    return _safe_archive_entries(raw)


async def read_zip_upload(file: UploadFile) -> dict[str, str]:
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(415, "Upload a .zip repository archive")
    chunks = []
    size = 0
    while chunk := await file.read(1024 * 1024):
        size += len(chunk)
        if size > settings.max_upload_size:
            raise HTTPException(413, "Upload exceeds the configured size limit")
        chunks.append(chunk)
    return read_zip_bytes(file.filename, b"".join(chunks))


async def github_files(url: str) -> tuple[dict[str, str], dict[str, str]]:
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in {"github.com", "www.github.com"}:
        raise HTTPException(400, "Enter an HTTPS URL from github.com")
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2 or any(p in {".", ".."} for p in parts):
        raise HTTPException(400, "Use a public repository URL such as https://github.com/owner/repository")
    owner, repo = parts[:2]
    repo = repo.removesuffix(".git")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", owner) or not re.fullmatch(r"[A-Za-z0-9_.-]+", repo):
        raise HTTPException(400, "Repository URL contains unsupported characters")
    api = f"https://api.github.com/repos/{owner}/{repo}"
    timeout = httpx.Timeout(20, connect=5)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=False, headers={"Accept": "application/vnd.github+json", "User-Agent": "DocuMind-AI"}) as client:
        try:
            response = await client.get(api)
            if response.status_code == 404:
                raise HTTPException(404, "Repository was not found or is private")
            if response.status_code == 403:
                raise HTTPException(429, "GitHub is rate limiting requests. Try again later.")
            response.raise_for_status()
            metadata = response.json()
            if metadata.get("private"):
                raise HTTPException(403, "Only public repositories can be imported")
            branch = metadata.get("default_branch", "main")
            archive_url = f"https://api.github.com/repos/{owner}/{repo}/zipball/{branch}"
            archive_response = await client.get(archive_url)
            download_url = archive_url
            if archive_response.status_code in (301, 302, 303, 307, 308):
                redirect = urlparse(archive_response.headers.get("location", ""))
                if redirect.scheme != "https" or redirect.hostname not in {"codeload.github.com", "api.github.com"}:
                    raise HTTPException(400, "GitHub returned an unsafe archive redirect")
                download_url = redirect.geturl()
            async with client.stream("GET", download_url) as archive_response:
                archive_response.raise_for_status()
                declared_size = int(archive_response.headers.get("content-length", "0") or 0)
                if declared_size > settings.max_upload_size:
                    raise HTTPException(413, "GitHub archive exceeds the configured size limit")
                chunks, downloaded = [], 0
                async for chunk in archive_response.aiter_bytes():
                    downloaded += len(chunk)
                    if downloaded > settings.max_upload_size:
                        raise HTTPException(413, "GitHub archive exceeds the configured size limit")
                    chunks.append(chunk)
            files = _safe_archive_entries(b"".join(chunks))
            normalized = {}
            first = next(iter(files), "")
            root = first.split("/", 1)[0]
            for name, content in files.items():
                clean = name[len(root) + 1:] if name.startswith(root + "/") else name
                normalized[clean] = content
            return normalized, {"repository_url": f"https://github.com/{owner}/{repo}", "default_branch": branch, "stars": metadata.get("stargazers_count", 0), "description": metadata.get("description") or ""}
        except HTTPException:
            raise
        except (httpx.HTTPError, ValueError) as exc:
            raise HTTPException(502, "Unable to retrieve that GitHub repository right now") from exc


def _line(node) -> int:
    return getattr(node, "lineno", 1)


def analyze(files: dict[str, str]) -> dict:
    functions, classes, endpoints, dependencies = [], [], [], set()
    module_edges = []
    module_by_path = {}
    for source_path in files:
        module_parts = list(PurePosixPath(source_path).with_suffix("").parts)
        if module_parts and module_parts[-1] == "__init__":
            module_parts.pop()
        module_by_path[".".join(module_parts)] = source_path
    def add_module_edge(source_path, module_name):
        target = module_by_path.get(module_name)
        if target and target != source_path and not any(e["source"] == source_path and e["target"] == target for e in module_edges):
            module_edges.append({"source": source_path, "target": target, "module": module_name, "kind": "import"})
    languages = Counter()
    total_lines = 0
    for path, source in files.items():
        suffix = PurePosixPath(path).suffix.lower()
        languages[LANGUAGES.get(suffix, "Configuration")] += 1
        total_lines += source.count("\n") + bool(source)
        if suffix == ".py":
            try:
                tree = ast.parse(source, filename=path)
            except SyntaxError:
                continue
            for node in tree.body:
                if isinstance(node, (ast.Import, ast.ImportFrom)):
                    if isinstance(node, ast.Import):
                        dependencies.update(alias.name.split(".")[0] for alias in node.names if alias.name)
                        for alias in node.names:
                            add_module_edge(path, alias.name)
                    elif node.module or node.level:
                        if node.module:
                            dependencies.add(node.module.split(".")[0])
                        if node.level:
                            parent = list(PurePosixPath(path).with_suffix("").parts[:-1])
                            base = parent[:max(0, len(parent) - node.level + 1)]
                            module_name = ".".join([*base, node.module] if node.module else base)
                        else:
                            module_name = node.module
                        add_module_edge(path, module_name)
                        for alias in node.names:
                            add_module_edge(path, f"{module_name}.{alias.name}")
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    parent_class = next((c.name for c in ast.walk(tree) if isinstance(c, ast.ClassDef) and c.lineno < node.lineno <= getattr(c, "end_lineno", c.lineno)), None)
                    item = {"name": node.name, "qualified_name": f"{parent_class}.{node.name}" if parent_class else node.name, "path": path, "start_line": node.lineno, "end_line": getattr(node, "end_lineno", node.lineno), "parameters": [a.arg for a in node.args.args], "parameter_types": {a.arg: ast.unparse(a.annotation) for a in node.args.args if a.annotation}, "return_type": ast.unparse(node.returns) if node.returns else None, "docstring": ast.get_docstring(node), "is_async": isinstance(node, ast.AsyncFunctionDef), "decorators": [ast.unparse(d) for d in node.decorator_list]}
                    functions.append(item)
                    for decorator in node.decorator_list:
                        call = decorator if isinstance(decorator, ast.Call) else None
                        func = call.func if call else decorator
                        route_method = func.attr.lower() if isinstance(func, ast.Attribute) else ""
                        if isinstance(func, ast.Attribute) and route_method in {"get", "post", "put", "patch", "delete", "options", "route"} and call and call.args and isinstance(call.args[0], ast.Constant) and isinstance(call.args[0].value, str):
                            methods = [route_method.upper()]
                            if route_method == "route":
                                methods = [x.value.upper() for kw in call.keywords if kw.arg == "methods" and isinstance(kw.value, (ast.List, ast.Tuple)) for x in kw.value.elts if isinstance(x, ast.Constant) and isinstance(x.value, str)] or ["GET"]
                            for method in methods:
                                endpoints.append({"method": method, "path": call.args[0].value, "handler": node.name, "source": path, "start_line": node.lineno, "end_line": getattr(node, "end_lineno", node.lineno), "description": (ast.get_docstring(node) or "").split("\n")[0]})
                elif isinstance(node, ast.ClassDef):
                    classes.append({"name": node.name, "path": path, "start_line": node.lineno, "end_line": getattr(node, "end_lineno", node.lineno), "docstring": ast.get_docstring(node), "bases": [ast.unparse(b) for b in node.bases], "methods": [n.name for n in node.body if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]})
        elif suffix in {".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"}:
            for match in re.finditer(r"(?:import|require\()\s*(?:[^'\"]*?from\s*)?['\"]([^'\"]+)['\"]", source):
                imported = match.group(1)
                dependencies.add(imported)
                if imported.startswith("."):
                    base = str(PurePosixPath(path).parent / imported)
                    normalized = str(PurePosixPath(base))
                    for candidate, candidate_path in module_by_path.items():
                        if candidate == normalized.replace("/", ".") or candidate_path.rsplit(".", 1)[0] == normalized:
                            add_module_edge(path, candidate)
            for match in re.finditer(r"\b(?:app|router)\.(get|post|put|patch|delete|options)\s*\(\s*['\"]([^'\"]+)['\"]", source, re.I):
                line = source.count("\n", 0, match.start()) + 1
                endpoints.append({"method": match.group(1).upper(), "path": match.group(2), "handler": "Express route", "source": path, "start_line": line, "end_line": line, "description": ""})
    module_roots = set()
    for path in files:
        parts = list(PurePosixPath(path).with_suffix("").parts)
        if parts and parts[-1] == "__init__":
            parts.pop()
        for end in range(1, len(parts) + 1):
            module_roots.add(".".join(parts[:end]))
            module_roots.add(parts[end - 1])
    external = sorted(d for d in dependencies if d and d not in module_roots and d not in sys.stdlib_module_names and d not in keyword.kwlist and not d.startswith("."))
    return {"files": [{"path": path, "language": LANGUAGES.get(PurePosixPath(path).suffix.lower(), "Configuration"), "lines": source.count("\n") + bool(source), "size": len(source.encode()), "preview": source[:3000]} for path, source in files.items()], "functions": sorted(functions, key=lambda x: (x["path"], x["start_line"])), "classes": sorted(classes, key=lambda x: (x["path"], x["start_line"])), "endpoints": sorted(endpoints, key=lambda x: (x["source"], x["start_line"])), "module_edges": sorted(module_edges, key=lambda x: (x["source"], x["target"])), "dependencies": external, "file_count": len(files), "total_lines": total_lines, "languages": dict(languages), "frameworks": _frameworks(files), "entry_points": [p for p in files if PurePosixPath(p).name in {"main.py", "app.py", "manage.py", "index.js", "index.ts", "server.js", "server.ts"}], "database_hints": [p for p, s in files.items() if re.search(r"(?i)(sqlalchemy|pymongo|motor|mongoose|psycopg|sqlite3|django\.db|prisma)", s)], "analyzed_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat()}


def _frameworks(files):
    content = "\n".join(files.values())
    checks = [("FastAPI", r"\bFastAPI\b"), ("Flask", r"\bFlask\b"), ("Django", r"\bdjango\b"), ("React", r"\breact\b"), ("Express", r"\bexpress\b"), ("SQLAlchemy", r"\bSQLAlchemy\b")]
    return [name for name, pattern in checks if re.search(pattern, content, re.I)]


def quality(analysis: dict):
    functions, classes, endpoints = analysis["functions"], analysis["classes"], analysis["endpoints"]
    documented_functions = sum(bool(x["docstring"]) for x in functions)
    documented_classes = sum(bool(x["docstring"]) for x in classes)
    documented_endpoints = sum(bool(x["description"]) for x in endpoints)
    checks = [
        ("Functions with docstrings", documented_functions, len(functions)),
        ("Classes with docstrings", documented_classes, len(classes)),
        ("Endpoints with descriptions", documented_endpoints, len(endpoints)),
    ]
    total, documented = sum(n for _, _, n in checks), sum(v for _, v, _ in checks)
    coverage = round(documented / total * 100) if total else 100
    files = {f["path"] for f in analysis["files"]}
    readme = any(PurePosixPath(p).name.lower().startswith("readme") for p in files)
    setup = any(PurePosixPath(p).name.lower() in {"pyproject.toml", "requirements.txt", "package.json", "dockerfile", "makefile"} for p in files)
    missing = [f"Add a README with project purpose and usage." for _ in range(1) if not readme]
    missing += ["Document installation and environment setup from the project configuration."] if not setup else []
    score = round((coverage * 0.8) + (10 if readme else 0) + (10 if setup else 0))
    return {"score": min(100, score), "coverage": coverage, "functions": {"total": len(functions), "documented": documented_functions, "undocumented": len(functions) - documented_functions}, "classes": {"total": len(classes), "documented": documented_classes, "undocumented": len(classes) - documented_classes}, "endpoints": {"total": len(endpoints), "documented": documented_endpoints}, "readme_present": readme, "setup_files_present": setup, "recommendations": missing + ([f"Add docstrings to {len(functions) - documented_functions} undocumented functions."] if len(functions) > documented_functions else []) + ([f"Document {len(endpoints) - documented_endpoints} API endpoints."] if len(endpoints) > documented_endpoints else []), "method": "Objective source coverage (80%) plus README and setup-file presence (20%); no subjective AI score."}
