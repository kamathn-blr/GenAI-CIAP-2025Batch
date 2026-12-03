import io
import asyncio
import zipfile
import uuid

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.analysis import _safe_archive_entries, analyze, quality
from app.auth import create_token, decode_token, hash_password, verify_password
from app.documents import answer, architecture, build_document
from app.main import app


def archive(entries):
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w") as zf:
        for name, body in entries.items():
            zf.writestr(name, body)
    return output.getvalue()


def test_python_ast_extracts_symbols_and_fastapi_routes():
    result = analyze({"app/routes.py": "from fastapi import FastAPI\napp = FastAPI()\n\nclass Store:\n    def get(self, key: str) -> str:\n        return key\n\n@app.get('/items/{key}')\ndef read_item(key: str):\n    return key\n"})
    assert [item["name"] for item in result["classes"]] == ["Store"]
    assert "get" in [item["name"] for item in result["functions"]]
    endpoint = result["endpoints"][0]
    assert (endpoint["method"], endpoint["path"], endpoint["handler"]) == ("GET", "/items/{key}", "read_item")
    assert "FastAPI" in result["frameworks"]


def test_flask_and_express_routes_are_detected():
    result = analyze({"app.py": "from flask import Flask\napp = Flask(__name__)\n@app.route('/health', methods=['GET', 'POST'])\ndef health():\n    return 'ok'\n", "server.js": "const express = require('express'); const app = express();\napp.get('/users', handler);"})
    observed = {(item["method"], item["path"]) for item in result["endpoints"]}
    assert {("GET", "/health"), ("POST", "/health"), ("GET", "/users")} <= observed
    assert "Flask" in result["frameworks"] and "Express" in result["frameworks"]


def test_internal_import_relationships_are_source_grounded():
    result = analyze({"app/main.py": "from app.auth import require_user\nfrom .database import Store\n", "app/auth.py": "def require_user():\n    return None\n", "app/database.py": "class Store:\n    pass\n"})
    edges = {(edge["source"], edge["target"]) for edge in result["module_edges"]}
    assert ("app/main.py", "app/auth.py") in edges
    assert ("app/main.py", "app/database.py") in edges


def test_archive_filters_generated_and_secret_files():
    files = _safe_archive_entries(archive({"repo/app.py": "print('safe')", "repo/node_modules/lib/a.js": "ignored", "repo/.env": "SECRET=not-for-llm", "repo/data.bin": "binary"}))
    assert list(files) == ["repo/app.py"]


def test_archive_rejects_path_traversal():
    with pytest.raises(HTTPException) as error:
        _safe_archive_entries(archive({"../outside.py": "print('no')"}))
    assert error.value.status_code == 400


def test_archive_rejects_windows_drive_paths():
    with pytest.raises(HTTPException):
        _safe_archive_entries(archive({"C:/outside.py": "print('no')"}))


def test_quality_is_transparent_and_rewards_readme_and_setup():
    result = analyze({"README.md": "# Sample", "requirements.txt": "fastapi", "app.py": "def without_docs():\n    pass\n"})
    score = quality(result)
    assert score["functions"] == {"total": 1, "documented": 0, "undocumented": 1}
    assert score["readme_present"] and score["setup_files_present"]
    assert score["score"] == 20


def test_document_and_architecture_include_observed_evidence():
    project = {"name": "Example", "analysis": analyze({"app/routes.py": "from app.store import list_items\n", "app/store.py": "def list_items():\n    return []\n"})}
    doc = build_document("reference", project)
    assert "app/store.py:1" in doc["content"]
    assert "app/routes.py" in doc["source_references"]
    diagram = architecture(project["analysis"])
    assert "flowchart LR" in diagram["mermaid"]
    assert "imports" in diagram["mermaid"]


def test_retrieval_cites_matching_files_and_marks_missing_evidence():
    project = {"name": "Example", "analysis": analyze({"app/auth.py": "def authenticate_user(token):\n    return token\n", "app/main.py": "def launch():\n    pass\n"})}
    response = asyncio.run(answer(project, "Where is authenticate_user defined?"))
    assert response["grounded"] is True
    assert response["sources"][0]["path"] == "app/auth.py"
    missing = asyncio.run(answer(project, "Explain the submarine payment integration"))
    assert missing["grounded"] is False
    assert missing["sources"] == []


def test_password_hash_and_signed_token_roundtrip(monkeypatch):
    import app.auth as auth
    monkeypatch.setattr(auth.settings, "jwt_secret_key", "test-signing-key-that-is-long-enough")
    stored = hash_password("long test password")
    assert verify_password("long test password", stored)
    assert not verify_password("wrong password", stored)
    token = create_token("user-123")
    assert decode_token(token) == "user-123"
    with pytest.raises(HTTPException):
        decode_token(token + "x")


def test_http_auth_upload_and_project_isolation():
    client = TestClient(app)
    suffix = uuid.uuid4().hex[:12]
    first = client.post("/api/auth/register", json={"name": "Reviewer One", "email": f"one-{suffix}@example.com", "password": "correct horse battery"})
    second = client.post("/api/auth/register", json={"name": "Reviewer Two", "email": f"two-{suffix}@example.com", "password": "correct horse battery"})
    assert first.status_code == 200 and second.status_code == 200
    headers = {"Authorization": "Bearer " + first.json()["access_token"]}
    other = {"Authorization": "Bearer " + second.json()["access_token"]}
    response = client.post("/api/projects/upload", headers=headers, files={"file": ("sample.zip", archive({"sample.py": "def hello(name: str):\n    return name\n"}), "application/zip")})
    assert response.status_code == 200
    project_id = response.json()["project"]["id"]
    assert client.get(f"/api/projects/{project_id}/analysis", headers=headers).status_code == 200
    assert client.get(f"/api/projects/{project_id}", headers=other).status_code == 404


def test_github_import_rejects_non_github_hosts():
    from app.analysis import github_files
    with pytest.raises(HTTPException) as error:
        asyncio.run(github_files("https://127.0.0.1/private/repository"))
    assert error.value.status_code == 400


def test_document_edit_versions_restore_and_exports():
    client = TestClient(app)
    suffix = uuid.uuid4().hex[:12]
    account = client.post("/api/auth/register", json={"name": "Document editor", "email": f"editor-{suffix}@example.com", "password": "correct horse battery"})
    headers = {"Authorization": "Bearer " + account.json()["access_token"]}
    uploaded = client.post("/api/projects/upload", headers=headers, files={"file": ("docs.zip", archive({"src.py": "def run():\n    return True\n"}), "application/zip")})
    project_id = uploaded.json()["project"]["id"]
    generated = client.post(f"/api/projects/{project_id}/generate", headers=headers, json={"document_type": "overview"})
    document = generated.json()["documents"][0]
    assert generated.status_code == 200 and document["generation_mode"] == "deterministic"
    edited = client.put(f"/api/projects/{project_id}/documents/{document['id']}", headers=headers, json={"content": "# My edit"})
    assert edited.json()["version"] == 2
    restored = client.post(f"/api/projects/{project_id}/documents/{document['id']}/restore/1", headers=headers)
    assert restored.json()["version"] == 3 and restored.json()["content"].startswith("# docs")
    assert client.get(f"/api/projects/{project_id}/export/markdown", headers=headers).status_code == 200
    assert client.get(f"/api/projects/{project_id}/export/html", headers=headers).status_code == 200
    assert client.get(f"/api/projects/{project_id}/export/pdf", headers=headers).status_code in {200, 501}


def test_chunked_upload_assembles_and_isolates():
    client = TestClient(app)
    suffix = uuid.uuid4().hex[:12]
    first = client.post("/api/auth/register", json={"name": "Chunk Owner", "email": f"chunk1-{suffix}@example.com", "password": "correct horse battery"})
    second = client.post("/api/auth/register", json={"name": "Chunk Other", "email": f"chunk2-{suffix}@example.com", "password": "correct horse battery"})
    headers = {"Authorization": "Bearer " + first.json()["access_token"]}
    other_headers = {"Authorization": "Bearer " + second.json()["access_token"]}

    payload = archive({"app.py": "def greet(who: str):\n    return who\n"})
    mid = len(payload) // 2
    parts = [payload[:mid], payload[mid:]]

    init = client.post("/api/projects/upload/init", headers=headers, json={"filename": "chunked.zip", "total_size": len(payload), "total_chunks": len(parts)})
    assert init.status_code == 200
    upload_id = init.json()["upload_id"]

    assert client.post(f"/api/projects/upload/chunk?upload_id={upload_id}&index=0", headers=other_headers, content=parts[0]).status_code == 404
    for index, part in enumerate(parts):
        res = client.post(f"/api/projects/upload/chunk?upload_id={upload_id}&index={index}", headers=headers, content=part)
        assert res.status_code == 200

    completed = client.post(f"/api/projects/upload/complete?upload_id={upload_id}", headers=headers)
    assert completed.status_code == 200
    assert completed.json()["project"]["name"] == "chunked"
    assert completed.json()["project"]["total_functions"] == 1
