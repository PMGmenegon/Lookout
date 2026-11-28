"""GET /redes/{id}/dossie com banco em memória e Gemini falso. Só dados fictícios."""

import json
from datetime import datetime

import pytest
from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401
from test_redes import cadeia  # noqa: F401

from app import dossie as modulo


def dossie(caso_id, cliente_id="fintech_a"):
    return cliente.get(f"/redes/{caso_id}/dossie", params={"cliente_id": cliente_id})


@pytest.fixture(autouse=True)
def gemini_fora(monkeypatch):
    def falha(conclusao, textos):
        raise TimeoutError

    monkeypatch.setattr(modulo, "_chamar_llm", falha)


def test_dossie_com_texto_fixo_quando_gemini_falha(cadeia):  # noqa: F811
    r = dossie(cadeia["origem"])
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["rede_id"].startswith("LK-")
    assert corpo["conclusao"] == (
        f"A rede {corpo['rede_id']} reúne 4 casos: 1 da Fintech A, que somam R$ 3.500, e 3 de outras instituições."
    )
    primeiro = corpo["insights"][0]
    assert primeiro["texto"] == (
        "É uma única operação, não 4 golpes soltos. 3 casos se ligam por 3 números e 3 chaves em comum; "
        "1 outro entra só pelo roteiro (86% de similaridade)."
    )
    assert primeiro["confianca"] == "alta"
    assert set(primeiro["evidencias"]) == {cadeia["origem"], cadeia["c2"], cadeia["c3"]}
    assert corpo["modus_operandi"] and len(corpo["limites"]) == 3


def test_evidencias_existem_na_rede(cadeia, repo):  # noqa: F811
    repo.contas["email:b@exemplo.com"] = "fintech_a"
    ids = set(cadeia.values())
    insights = dossie(cadeia["origem"]).json()["insights"]
    assert len(insights) == 2 and "R$ 7.000" in insights[1]["texto"]
    assert all(i["evidencias"] and set(i["evidencias"]) <= ids for i in insights)


def test_texto_do_gemini_e_usado_se_mantiver_os_numeros(cadeia, monkeypatch):  # noqa: F811
    def bom(conclusao, textos):
        return json.dumps({"conclusao": "Rede de 4 casos, 1 da Fintech A.", "textos": ["São 4 golpes da mesma operação."]})

    monkeypatch.setattr(modulo, "_chamar_llm", bom)
    corpo = dossie(cadeia["origem"]).json()
    assert corpo["conclusao"] == "Rede de 4 casos, 1 da Fintech A."
    assert corpo["insights"][0]["texto"] == "São 4 golpes da mesma operação."


@pytest.mark.parametrize("saida", [
    json.dumps({"conclusao": "Rede de 40 casos.", "textos": ["São 4 golpes."]}),  # número inventado
    json.dumps({"conclusao": "Rede de 4 casos.", "textos": []}),  # quantidade errada
    "isto não é json",
])
def test_texto_do_gemini_e_recusado(cadeia, monkeypatch, saida):  # noqa: F811
    monkeypatch.setattr(modulo, "_chamar_llm", lambda conclusao, textos: saida)
    corpo = dossie(cadeia["origem"]).json()
    assert corpo["conclusao"].startswith("A rede LK-") and corpo["insights"][0]["texto"].startswith("É uma única")


def test_escalada_perfil_e_vitimas_depois(extrator, repo):  # noqa: F811
    valores, ids = [1000, 1200, 2000, 2600], []
    for i, v in enumerate(valores):
        r = registro()
        r.dinheiro.valor = v
        r.dinheiro.data_hora = datetime.fromisoformat(f"2026-11-{20 + i}T10:00:00-03:00")
        extrator.append(r)
        ids.append(criar("fintech_a", RELATO_MARIA).json()["caso_id"])
        repo.casos[ids[-1]]["idade_vitima"] = 60 + i
    textos = [i["texto"] for i in dossie(ids[-1]).json()["insights"]]
    assert any("de R$ 1.100 na primeira metade para R$ 2.300 na segunda" in t for t in textos)
    assert any("de 60 a 63 anos" in t for t in textos)
    assert any(t.startswith("3 das 4 vítimas") and "em 20/11" in t for t in textos)


def test_caso_sozinho_nao_chama_gemini_nem_quebra(extrator):  # noqa: F811
    extrator.append(registro())
    caso = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    corpo = dossie(caso).json()
    assert corpo["insights"] == [] and "ainda não está ligado" in corpo["conclusao"]


def test_dossie_nao_vaza_e_respeita_cliente(cadeia):  # noqa: F811
    r = dossie(cadeia["origem"])
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Fintech B"):
        assert proibido not in r.text
    assert dossie(cadeia["origem"], "fintech_b").status_code == 404
