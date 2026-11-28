"""Fundação da API (Pessoa 2). Sem banco e sem Gemini."""

import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db import _url_base  # noqa: E402
from app.main import app  # noqa: E402

cliente = TestClient(app)


def test_health():
    r = cliente.get("/health")
    assert r.status_code == 200
    assert r.json() == {"ok": True}


def test_cors_libera_o_front():
    r = cliente.get("/health", headers={"Origin": "http://localhost:5173"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors_bloqueia_outra_origem():
    r = cliente.get("/health", headers={"Origin": "http://exemplo.com"})
    assert "access-control-allow-origin" not in r.headers


def test_url_do_supabase_sem_sufixo_rest():
    assert _url_base("https://abc.supabase.co/rest/v1/") == "https://abc.supabase.co"
    assert _url_base("https://abc.supabase.co") == "https://abc.supabase.co"
