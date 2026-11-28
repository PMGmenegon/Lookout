"""Banco em memória para os testes da API (o CI não tem Supabase)."""

import sys
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db, redes  # noqa: E402


class RepoFalso:
    def __init__(self):
        self.casos, self.indicadores, self.vinculos, self.ligacoes = {}, {}, set(), []
        self.embeddings, self.parecidos, self.contas = {}, [], {}
        self.execucoes = []

    def inserir_caso(self, cliente_id, relato, registro, roteiro_resumo):
        criado = datetime(2026, 11, 28, 10, 0, tzinfo=timezone.utc) + timedelta(minutes=len(self.casos))
        caso = {"id": str(uuid.uuid4()), "cliente_id": cliente_id, "relato": relato, "registro": registro,
                "idade_vitima": None, "rede_codigo": None, "rede_titulo": None, "criado_em": criado.isoformat()}
        self.casos[caso["id"]] = caso
        return caso

    def obter_casos(self, ids):
        return [self.casos[i] for i in ids if i in self.casos]

    def upsert_indicador(self, tipo, valor):
        return self.indicadores.setdefault((tipo, valor), str(uuid.uuid4()))

    def vincular_indicador(self, caso_id, indicador_id):
        self.vinculos.add((caso_id, indicador_id))

    def casos_do_indicador(self, indicador_id):
        return [c for c, i in self.vinculos if i == indicador_id]

    def inserir_ligacoes(self, ligacoes):
        self.ligacoes += ligacoes

    def ligacoes_do_caso(self, caso_id):
        return [l for l in self.ligacoes if caso_id in (l["caso_origem"], l["caso_destino"])]

    def ligacoes_dos_casos(self, ids):
        return [l for l in self.ligacoes if l["caso_origem"] in ids or l["caso_destino"] in ids]

    def indicadores_por_valor(self, valores):
        return [{"tipo": t, "valor": v, "conta_cliente_id": self.contas.get(v)}
                for t, v in self.indicadores if v in valores]

    def inserir_execucao(self, linha):
        self.execucoes.append({**linha, "executada_em": "2026-11-28T15:00:00+00:00"})
        return self.execucoes[-1]

    def salvar_embedding(self, caso_id, embedding):
        self.embeddings[caso_id] = embedding

    def roteiros_parecidos(self, embedding, limiar, excluir):
        return [p for p in self.parecidos if p["id"] != excluir and p["similaridade"] >= limiar]


@pytest.fixture
def repo(monkeypatch):
    falso = RepoFalso()
    monkeypatch.setattr(db, "repo", falso)
    redes._cache.clear()
    return falso
