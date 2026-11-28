"""GET /redes/{caso_id} com banco em memória. Só dados fictícios."""

import pytest
from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401

from app import casos


def rede(caso_id, cliente_id="fintech_a"):
    return cliente.get(f"/redes/{caso_id}", params={"cliente_id": cliente_id})


@pytest.fixture
def cadeia(extrator, repo, monkeypatch):  # noqa: F811
    """c3 (nível 3) - c2 (nível 2) - origem (nível 1), mais um caso que só entra pelo roteiro (nível 4)."""
    extrator += [
        registro(telefone="+5583998120052", chave="b@exemplo.com"),  # c3, outro cliente
        registro(telefone="+5583998120051", chave="b@exemplo.com"),  # c2, outro cliente
        registro(telefone="+5583998120059", chave="z@exemplo.com"),  # só roteiro, outro cliente
        registro(telefone="+5583998120051", chave="a@exemplo.com"),  # origem
    ]
    c3 = criar("fintech_b", RELATO_JOAO).json()["caso_id"]
    c2 = criar("fintech_b", RELATO_JOAO).json()["caso_id"]
    so_roteiro = criar("fintech_b", RELATO_JOAO).json()["caso_id"]
    repo.casos[c2]["idade_vitima"] = 70
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": so_roteiro, "cliente_id": "fintech_b", "similaridade": 0.92}]
    origem = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    repo.casos[origem]["idade_vitima"] = 66
    return {"origem": origem, "c2": c2, "c3": c3, "so_roteiro": so_roteiro}


def test_niveis_da_rede(cadeia):
    r = rede(cadeia["origem"])
    assert r.status_code == 200
    corpo = r.json()
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert {i: c["nivel"] for i, c in por_id.items()} == {
        cadeia["origem"]: 1, cadeia["c2"]: 2, cadeia["c3"]: 3, cadeia["so_roteiro"]: 4,
    }
    quarto = por_id[cadeia["so_roteiro"]]
    assert (quarto["roteiro_similar_a"], quarto["similaridade"]) == (cadeia["origem"], 0.92)
    assert corpo["caso_origem"] == cadeia["origem"] and corpo["id"].startswith("LK-")
    assert corpo["casos"][0]["id"] == cadeia["origem"]


def test_privacidade_na_rede(cadeia):
    r = rede(cadeia["origem"])
    por_id = {c["id"]: c for c in r.json()["casos"]}
    proprio, outro = por_id[cadeia["origem"]], por_id[cadeia["c2"]]
    assert (proprio["proprio"], proprio["valor"], proprio["idade_vitima"]) == (True, 3500.0, 66)
    assert proprio["instituicao"] == "Fintech A"
    assert (outro["proprio"], outro["valor"], outro["idade_vitima"]) == (False, None, None)
    assert outro["instituicao"] == "Outra instituição"
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Fintech B", "fintech_b"):
        assert proibido not in r.text


def test_indicadores_da_rede(cadeia, repo):
    repo.contas["email:a@exemplo.com"] = "fintech_a"
    repo.contas["email:b@exemplo.com"] = "fintech_b"
    corpo = rede(cadeia["origem"]).json()
    ids = {i["id"] for i in corpo["indicadores"]}
    for c in corpo["casos"]:
        assert c["telefone_id"] in ids and c["chave_id"] in ids
    assert len([i for i in corpo["indicadores"] if i["tipo"] == "telefone"]) == 3
    proprias = [i for i in corpo["indicadores"] if i["conta_propria"]]
    assert [i["label"] for i in proprias] == ["Conta na Fintech A · a***@exemplo.com"]
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert por_id[cadeia["origem"]]["telefone_id"] == por_id[cadeia["c2"]]["telefone_id"]


def test_caso_sozinho_e_rede_de_um(extrator):  # noqa: F811
    extrator.append(registro())
    caso = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    corpo = rede(caso).json()
    assert [(c["id"], c["nivel"]) for c in corpo["casos"]] == [(caso, 1)]
    assert corpo["titulo"] == "falsa central"


def test_codigo_da_rede_vem_do_caso(extrator, repo):  # noqa: F811
    extrator.append(registro())
    caso = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    repo.casos[caso].update(rede_codigo="LK-07", rede_titulo="falsa central com “conta segura”")
    corpo = rede(caso).json()
    assert (corpo["id"], corpo["titulo"]) == ("LK-07", "falsa central com “conta segura”")


def test_rede_de_outro_cliente_e_404(cadeia):
    assert rede(cadeia["origem"], "fintech_b").status_code == 404
    assert rede("nao-e-uuid").status_code == 404
    assert rede(cadeia["origem"], "banco_x").status_code == 422


def test_caso_so_por_roteiro_traz_a_rede_do_parecido(extrator, repo, monkeypatch):  # noqa: F811
    """Telefone e chave novos, roteiro conhecido: o parecido e os casos dos indicadores dele entram no nível 4."""
    extrator += [
        registro(telefone="+5583998120051", chave="b@exemplo.com"),  # vizinho do parecido
        registro(telefone="+5583998120051", chave="c@exemplo.com"),  # parecido
        registro(telefone="+5583998120057", chave="novo@exemplo.com"),  # origem
    ]
    vizinho = criar("fintech_b", RELATO_JOAO).json()["caso_id"]
    parecido = criar("fintech_b", RELATO_JOAO).json()["caso_id"]
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": parecido, "cliente_id": "fintech_b", "similaridade": 0.94}]
    origem = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    corpo = rede(origem).json()
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert {i: c["nivel"] for i, c in por_id.items()} == {origem: 1, parecido: 4, vizinho: 4}
    assert por_id[parecido]["roteiro_similar_a"] == origem and por_id[vizinho]["roteiro_similar_a"] is None
    assert all(c["valor"] is None for i, c in por_id.items() if i != origem)
    assert len([i for i in corpo["indicadores"] if i["tipo"] == "telefone"]) == 2
