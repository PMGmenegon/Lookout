"""Banco em memória para os testes da API (o CI não tem Supabase)."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db, redes  # noqa: E402
from app.repo_memoria import RepoMemoria  # noqa: E402


@pytest.fixture
def repo(monkeypatch):
    falso = RepoMemoria()
    monkeypatch.setattr(db, "repo", falso)
    redes._cache.clear()
    return falso
