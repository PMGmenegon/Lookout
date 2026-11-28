"""Consultas em lotes e comportamento do banco em memória."""

from types import SimpleNamespace

from app import db
from app import casos
from app.repo_memoria import RepoMemoria
from scripts import carregar_base
from scripts.carregar_base import gravar, ler_base, montar_carga


class Consulta:
    def __init__(self, banco, tabela):
        self.banco, self.tabela = banco, tabela

    def select(self, colunas):
        return self

    def in_(self, campo, valores):
        self.banco.chamadas.append((self.tabela, campo, list(valores)))
        self.campo, self.valores = campo, valores
        return self

    def execute(self):
        if self.tabela == "casos":
            return SimpleNamespace(data=[{"id": i} for i in self.valores])
        return SimpleNamespace(data=[l for l in self.banco.ligacoes if l[self.campo] in self.valores])


class Banco:
    def __init__(self):
        self.chamadas = []
        self.ligacoes = [{"caso_origem": "0", "caso_destino": "40", "motivo": "telefone", "score": 1.0}]

    def table(self, nome):
        return Consulta(self, nome)


def test_caminho_da_base_configuravel(monkeypatch, tmp_path):
    padrao, alternativo, configurado = (tmp_path / n for n in ("padrao.json", "alternativo.json", "configurado.json"))
    padrao.write_text('{"origem": "padrao"}', encoding="utf-8")
    alternativo.write_text('{"origem": "alternativo"}', encoding="utf-8")
    configurado.write_text('{"origem": "configurado"}', encoding="utf-8")
    monkeypatch.setattr(carregar_base, "ARQUIVO", padrao)
    monkeypatch.setattr(carregar_base, "ARQUIVO_BACKEND", alternativo)
    monkeypatch.delenv("LOOKOUT_DADOS", raising=False)
    assert ler_base()["origem"] == "padrao"
    monkeypatch.setenv("LOOKOUT_DADOS", str(configurado))
    assert ler_base()["origem"] == "configurado"
    monkeypatch.delenv("LOOKOUT_DADOS")
    padrao.unlink()
    assert ler_base()["origem"] == "alternativo"


def test_consultas_em_lotes_e_deduplicacao(monkeypatch):
    banco = Banco()
    monkeypatch.setattr(db, "get_db", lambda: banco)
    ids = [str(i) for i in range(95)]
    assert len(db.Repo().obter_casos(ids)) == 95
    assert [len(c[2]) for c in banco.chamadas] == [40, 40, 15]
    banco.chamadas.clear()
    assert db.Repo().ligacoes_dos_casos(ids) == banco.ligacoes
    assert len(banco.chamadas) == 6
    assert all(len(c[2]) <= 40 for c in banco.chamadas)
    assert {c[1] for c in banco.chamadas} == {"caso_origem", "caso_destino"}


def test_carga_em_memoria_idempotente():
    from datetime import date

    repo = RepoMemoria()
    carga = montar_carga(ler_base(), date(2026, 11, 28))
    gravar(repo, carga)
    totais = (len(repo.casos), len(repo.indicadores), len(repo.vinculos), len(repo.ligacoes), len(repo.execucoes))
    gravar(repo, carga)
    assert totais == (len(repo.casos), len(repo.indicadores), len(repo.vinculos), len(repo.ligacoes), len(repo.execucoes))


def test_roteiros_por_cosseno_e_override():
    repo = RepoMemoria()
    repo.casos = {"a": {"cliente_id": "citibank"}, "b": {"cliente_id": "inst_b"}}
    repo.salvar_embedding("a", [1.0, 0.0])
    repo.salvar_embedding("b", [0.9, 0.1])
    assert repo.roteiros_parecidos([1.0, 0.0], 0.9, "a")[0]["id"] == "b"
    repo.parecidos = []
    assert repo.roteiros_parecidos([1.0, 0.0], 0.9, "a") == []


def test_carga_tenta_embeddings_por_padrao_e_avisa_uma_vez(monkeypatch, capsys):
    import sys
    from datetime import date

    import dotenv

    dados = ler_base()
    carga = montar_carga(dados, date(2026, 11, 28))
    sem_vetor = dados["redes"][0]["roteiro"]
    chamadas = []
    repo = RepoMemoria()
    monkeypatch.setattr(sys, "argv", ["carregar_base"])
    monkeypatch.setattr(dotenv, "load_dotenv", lambda: None)
    monkeypatch.setattr(db, "get_db", lambda: object())
    monkeypatch.setattr(db, "repo", repo)
    monkeypatch.setattr(carregar_base, "ler_base", lambda: dados)
    monkeypatch.setattr(carregar_base, "montar_carga", lambda dados, hoje: carga)
    monkeypatch.setattr(carregar_base, "gravar", lambda banco, carga: None)
    monkeypatch.setattr(casos, "_texto_do_roteiro", lambda r: r.contato.roteiro_resumo)

    def gerar(texto):
        chamadas.append(texto)
        return None if texto == sem_vetor else [1.0, 0.0]

    monkeypatch.setattr(casos, "_gerar_embedding", gerar)
    carregar_base.main()
    assert len(chamadas) == len(set(chamadas))
    assert sem_vetor in chamadas
    assert all((c["id"] in repo.embeddings) == (c["roteiro_resumo"] != sem_vetor) for c in carga["casos"])
    assert ("AVISO: sem embedding do roteiro em LK-07. "
            "Ligue LLM_EMBEDDINGS_ATIVO=1 no .env e rode de novo.") in capsys.readouterr().out
