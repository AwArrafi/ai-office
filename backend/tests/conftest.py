import pytest
from fastapi.testclient import TestClient

from app import db, main, sandbox


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", str(tmp_path / "test.db"))

    async def no_docker():
        return {"ok": False, "image": sandbox.IMAGE, "error": "dinonaktifkan di test"}

    monkeypatch.setattr(sandbox, "status", no_docker)  # tests never touch real Docker unless they opt in
    with TestClient(main.app) as c:
        yield c
