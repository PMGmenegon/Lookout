"""Integração da base fictícia com o contrato do frontend."""

from datetime import date, datetime

from fastapi.testclient import TestClient

from app import casos
from app.ia.extracao import FUSO
from app.main import app
from app.schemas import RegistroCaso
from scripts.carregar_base import gravar, ler_base, montar_carga


def test_montar_carga():
    carga = montar_carga(ler_base(), datetime.now(FUSO).date())
    assert len(carga["casos"]) == 98
    assert len(carga["redes"]) == 4
    assert all(sum(c["rede_codigo"] == r["codigo"] for c in carga["casos"]) == 24 for r in carga["redes"])
    assert sum(l["motivo"] == "roteiro" for l in carga["ligacoes"]) == 8
    assert len(carga["execucoes"]) == 13


def test_ligacoes_da_carga_sao_unicas():
    dados = ler_base()
    primeiro = dados["ligacoes_roteiro"][0]
    dados["ligacoes_roteiro"].append({**primeiro, "score": 0.01})
    carga = montar_carga(dados, date(2026, 11, 28))
    ids = {c["carga_ref"]: c["id"] for c in carga["casos"]}
    chaves = [(l["caso_origem"], l["caso_destino"], l["motivo"]) for l in carga["ligacoes"]]
    assert len(chaves) == len(set(chaves))
    assert chaves.count((ids["LK-07#04"], ids["LK-07#03"], "telefone")) == 1
    roteiro = next(l for l in carga["ligacoes"]
                   if (l["caso_origem"], l["caso_destino"], l["motivo"])
                   == (ids[primeiro["a"]], ids[primeiro["b"]], "roteiro"))
    assert roteiro["score"] == primeiro["score"]


def test_fluxo_integrado(repo, monkeypatch):
    import json
    from pathlib import Path

    gravar(repo, montar_carga(ler_base(), datetime.now(FUSO).date()))
    relatos = json.loads((Path(__file__).resolve().parents[2] / "dados" / "relatos_demo.json").read_text(encoding="utf-8"))
    maria = next(r for r in relatos if r["id"] == "maria")
    monkeypatch.setattr(casos, "extrair", lambda relato, hoje: RegistroCaso.model_validate(maria["esperado"]["registro"]))
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: None)
    cliente = TestClient(app)
    entrada = {k: maria[k] for k in ("relato", "nome_vitima", "idade_vitima", "canal_entrada")}
    entrada["cliente_id"] = "citibank"
    novo = cliente.post("/casos", json=entrada)
    assert novo.status_code == 201
    assert novo.json()["rede"] == "LK-07"
    params = {"cliente_id": "citibank"}
    rede = cliente.get("/redes/LK-07", params=params).json()
    assert {c["nivel"] for c in rede["casos"]} == {1, 2, 3, 4}
    assert [c["id"] for c in rede["casos"] if c["nivel"] == 1] == [novo.json()["caso_id"]]
    assert any(i["conta_propria"] for i in rede["indicadores"])
    assert all(c["valor"] is None and c["nome_vitima"] is None and c["idade_vitima"] is None
               for c in rede["casos"] if not c["proprio"])
    assert cliente.get("/casos", params=params).json()[0]["caso_id"] == novo.json()["caso_id"]
    resumo = {r["codigo"]: r for r in cliente.get("/redes", params=params).json()}
    assert len(resumo) == 4
    assert resumo["LK-19"]["status"] == "em contenção" and resumo["LK-15"]["status"] == "contida"
    acoes = cliente.get("/redes/LK-07/acoes", params=params).json()
    assert {a["id"] for a in acoes} == {"bloqueio", "med", "pix", "push", "dict", "rc6", "coaf", "policia", "tels"}
    bloqueio = next(a for a in acoes if a["id"] == "bloqueio")
    corpo = {"cliente_id": "citibank", "rede": "LK-07", "analista": "Ana", "passos": [False] * len(bloqueio["passos"])}
    assert cliente.post("/acoes/bloqueio/execucoes", json=corpo).status_code == 422
    corpo["passos"] = [True] * len(bloqueio["passos"])
    assert cliente.post("/acoes/bloqueio/execucoes", json={**corpo, "analista": "  "}).status_code == 422
    execucao = cliente.post("/acoes/bloqueio/execucoes", json=corpo)
    assert execucao.status_code == 201
    assert cliente.post("/acoes/bloqueio/execucoes", json=corpo).json()["id"] == execucao.json()["id"]
    assert next(a for a in cliente.get("/redes/LK-07/acoes", params=params).json()
                if a["id"] == "bloqueio")["executada_em"]
    assert all(i["contido"] for i in cliente.get("/redes/LK-07", params=params).json()["indicadores"]
               if i["conta_propria"])
    monkeypatch.delenv("DEMO_RESET_ATIVO", raising=False)
    assert cliente.post("/demo/reset").status_code == 404
    monkeypatch.setenv("DEMO_RESET_ATIVO", "1")
    assert cliente.post("/demo/reset").json() == {"ok": True}
    assert novo.json()["caso_id"] not in repo.casos
    assert len(repo.execucoes) == 13
