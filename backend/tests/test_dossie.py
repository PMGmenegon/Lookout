"""GET /redes/{id}/dossie com banco em memória e Gemini falso. Só dados fictícios."""

import json
from datetime import datetime

import pytest
from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401
from test_redes import CODIGO, cadeia, marcar_rede  # noqa: F401

from app import dossie as modulo
from app import casos


def dossie(codigo=CODIGO, cliente_id="citibank"):
    return cliente.get(f"/redes/{codigo}/dossie", params={"cliente_id": cliente_id})


@pytest.fixture(autouse=True)
def gemini_fora(monkeypatch):
    def falha(conclusao, textos):
        raise TimeoutError

    monkeypatch.setattr(modulo, "_chamar_llm", falha)


def test_dossie_com_texto_fixo_quando_gemini_falha(cadeia):  # noqa: F811
    r = dossie()
    assert r.status_code == 200
    corpo = r.json()
    assert corpo["rede_id"].startswith("LK-")
    assert corpo["conclusao"] == (
        f"A rede {corpo['rede_id']} reúne 4 casos: 1 da Citibank, que somam R$ 3.500, e 3 de outras instituições."
    )
    primeiro = corpo["insights"][0]
    assert primeiro["texto"] == (
        "É uma única operação, não 4 golpes soltos. 3 casos se ligam por 1 número e 2 chaves em comum; "
        "1 outro entra só pelo roteiro (92% de similaridade)."
    )
    assert primeiro["confianca"] == "alta"
    assert set(primeiro["evidencias"]) == {cadeia["origem"], cadeia["c2"], cadeia["c3"]}
    assert corpo["modus_operandi"] and len(corpo["limites"]) == 3


def test_evidencias_existem_na_rede(cadeia, repo):  # noqa: F811
    repo.contas["email:b@exemplo.com"] = "citibank"
    ids = set(cadeia.values())
    insights = dossie().json()["insights"]
    assert len(insights) == 2 and "R$ 7.000" in insights[1]["texto"]
    assert all(i["evidencias"] and set(i["evidencias"]) <= ids for i in insights)


def test_texto_do_gemini_e_usado_se_mantiver_os_numeros(cadeia, monkeypatch):  # noqa: F811
    def bom(conclusao, textos):
        return json.dumps({"conclusao": "Rede de 4 casos, 1 da Citibank.", "textos": ["São 4 golpes da mesma operação."]})

    monkeypatch.setattr(modulo, "_chamar_llm", bom)
    corpo = dossie().json()
    assert corpo["conclusao"] == "Rede de 4 casos, 1 da Citibank."
    assert corpo["insights"][0]["texto"] == "São 4 golpes da mesma operação."


@pytest.mark.parametrize("saida", [
    json.dumps({"conclusao": "Rede de 40 casos.", "textos": ["São 4 golpes."]}),  # número inventado
    json.dumps({"conclusao": "Rede de 4 casos.", "textos": []}),  # quantidade errada
    "isto não é json",
])
def test_texto_do_gemini_e_recusado(cadeia, monkeypatch, saida):  # noqa: F811
    monkeypatch.setattr(modulo, "_chamar_llm", lambda conclusao, textos: saida)
    corpo = dossie().json()
    assert corpo["conclusao"].startswith("A rede LK-") and corpo["insights"][0]["texto"].startswith("É uma única")


def test_escalada_perfil_e_vitimas_depois(extrator, repo):  # noqa: F811
    valores, ids = [1000, 1200, 2000, 2600], []
    for i, v in enumerate(valores):
        r = registro()
        r.dinheiro.valor = v
        r.dinheiro.data_hora = datetime.fromisoformat(f"2026-11-{20 + i}T10:00:00-03:00")
        extrator.append(r)
        ids.append(criar("citibank", RELATO_MARIA).json()["caso_id"])
        repo.casos[ids[-1]]["idade_vitima"] = 60 + i
        repo.casos[ids[-1]]["criado_em"] = r.dinheiro.data_hora.isoformat()
    marcar_rede(repo, ids)
    textos = [i["texto"] for i in dossie().json()["insights"]]
    assert any("de R$ 1.100 na primeira metade para R$ 2.300 na segunda" in t for t in textos)
    assert any("de 60 a 63 anos" in t for t in textos)
    assert any(t.startswith("3 das 4 vítimas") and "em 20/11" in t for t in textos)


def test_caso_sozinho_nao_chama_gemini_nem_quebra(extrator, repo):  # noqa: F811
    extrator.append(registro())
    caso = criar("citibank", RELATO_MARIA).json()["caso_id"]
    marcar_rede(repo, [caso])
    corpo = dossie().json()
    assert corpo["insights"] == [] and "ainda não está ligado" in corpo["conclusao"]


def test_dossie_nao_vaza_e_respeita_cliente(cadeia):  # noqa: F811
    r = dossie()
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Instituição B"):
        assert proibido not in r.text
    assert dossie(cliente_id="inst_b").status_code == 200
    assert dossie("inexistente").status_code == 404


def test_dossie_de_caso_ligado_so_por_roteiro(extrator, repo, monkeypatch):  # noqa: F811
    extrator += [
        registro(telefone="+5583998120051", chave="b@exemplo.com"),
        registro(telefone="+5583998120051", chave="c@exemplo.com"),
        registro(telefone="+5583998120057", chave="novo@exemplo.com"),
    ]
    vizinho = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    parecido = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    marcar_rede(repo, [vizinho, parecido])
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": parecido, "cliente_id": "inst_b", "similaridade": 0.94}]
    origem = criar("citibank", RELATO_MARIA).json()["caso_id"]
    repo.inserir_ligacoes([{"caso_origem": vizinho, "caso_destino": parecido,
                            "motivo": "roteiro", "score": 0.99}])
    resposta = dossie()
    assert resposta.status_code == 200
    insight = resposta.json()["insights"][0]
    assert insight["confianca"] == "media"
    assert insight["rotulo"] == "Confiança média: ligação só pelo roteiro"
    assert "Este caso usa telefone e chave novos" in insight["texto"]
    assert "roteiro é o mesmo de 1 caso da rede (até 94% de similaridade)" in insight["texto"]
    assert insight["evidencias"] == [parecido] and origem not in insight["evidencias"]
