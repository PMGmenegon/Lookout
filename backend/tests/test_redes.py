"""GET /redes/{codigo} com banco em memória. Só dados fictícios."""

import pytest
from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401

from app import casos, redes

CODIGO = "LK-TESTE"


def rede(codigo=CODIGO, cliente_id="citibank"):
    return cliente.get(f"/redes/{codigo}", params={"cliente_id": cliente_id})


def marcar_rede(repo, ids):
    repo.redes[CODIGO] = {"codigo": CODIGO, "nome": "Central", "titulo": "falsa central",
                          "tipologia": "falsa_central", "roteiro": "Roteiro fictício.", "ordem": 0, "extras": {}}
    for caso_id in ids:
        repo.casos[caso_id]["rede_codigo"] = CODIGO
    redes._cache.clear()


@pytest.fixture
def cadeia(extrator, repo, monkeypatch):  # noqa: F811
    extrator += [
        registro(telefone="+5583998120052", chave="b@exemplo.com"),
        registro(telefone="+5583998120051", chave="b@exemplo.com"),
        registro(telefone="+5583998120059", chave="z@exemplo.com"),
        registro(telefone="+5583998120051", chave="a@exemplo.com"),
    ]
    c3 = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    c2 = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    so_roteiro = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    repo.casos[c2]["idade_vitima"] = 70
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": so_roteiro, "cliente_id": "inst_b", "similaridade": 0.92}]
    origem = criar("citibank", RELATO_MARIA).json()["caso_id"]
    repo.casos[origem]["idade_vitima"] = 66
    marcar_rede(repo, [origem, c2, c3, so_roteiro])
    return {"origem": origem, "c2": c2, "c3": c3, "so_roteiro": so_roteiro}


def test_niveis_da_rede(cadeia):
    corpo = rede().json()
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert {i: c["nivel"] for i, c in por_id.items()} == {
        cadeia["origem"]: 1, cadeia["c2"]: 2, cadeia["c3"]: 3, cadeia["so_roteiro"]: 4,
    }
    assert any({r["a"], r["b"]} == {cadeia["origem"], cadeia["so_roteiro"]} and r["score"] == 0.92
               for r in corpo["roteiros"])
    assert corpo["caso_raiz"] == cadeia["origem"] and corpo["codigo"] == CODIGO


def test_privacidade_na_rede(cadeia):
    r = rede()
    por_id = {c["id"]: c for c in r.json()["casos"]}
    proprio, outro = por_id[cadeia["origem"]], por_id[cadeia["c2"]]
    assert (proprio["proprio"], proprio["valor"], proprio["idade_vitima"]) == (True, 3500.0, 66)
    assert (outro["proprio"], outro["valor"], outro["idade_vitima"], outro["nome_vitima"]) == (False, None, None, None)
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Instituição B"):
        assert proibido not in r.text


def test_indicadores_da_rede(cadeia, repo):
    repo.contas["email:a@exemplo.com"] = "citibank"
    repo.contas["email:b@exemplo.com"] = "inst_b"
    corpo = rede().json()
    ids = {i["id"] for i in corpo["indicadores"]}
    proprias = [i for i in corpo["indicadores"] if i["conta_propria"]]
    assert [i["rotulo"] for i in proprias] == ["a***@exemplo.com"]
    assert all(i.startswith(("t:", "k:")) and len(i) == 14 for i in ids)
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert por_id[cadeia["origem"]]["telefone_id"] == por_id[cadeia["c2"]]["telefone_id"]


def test_caso_sozinho_e_rede_de_um(extrator, repo):  # noqa: F811
    extrator.append(registro())
    caso = criar("citibank", RELATO_MARIA).json()["caso_id"]
    marcar_rede(repo, [caso])
    corpo = rede().json()
    assert [(c["id"], c["nivel"]) for c in corpo["casos"]] == [(caso, 1)]
    assert corpo["titulo"] == "falsa central"


def test_acesso_por_codigo_e_privacidade_por_cliente(cadeia):
    assert rede(cliente_id="inst_b").status_code == 200
    assert rede("nao-existe").status_code == 404
    assert rede(cliente_id="banco_x").status_code == 422


def test_caso_so_por_roteiro_traz_a_rede_do_parecido(extrator, repo, monkeypatch):  # noqa: F811
    """Telefone e chave novos, roteiro conhecido: o parecido e os casos dos indicadores dele entram no nível 4."""
    extrator += [
        registro(telefone="+5583998120051", chave="b@exemplo.com"),  # vizinho do parecido
        registro(telefone="+5583998120051", chave="c@exemplo.com"),  # parecido
        registro(telefone="+5583998120057", chave="novo@exemplo.com"),  # origem
    ]
    vizinho = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    parecido = criar("inst_b", RELATO_JOAO).json()["caso_id"]
    marcar_rede(repo, [vizinho, parecido])
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": parecido, "cliente_id": "inst_b", "similaridade": 0.94}]
    criado = criar("citibank", RELATO_MARIA).json()
    origem = criado["caso_id"]
    assert criado["rede"] == CODIGO
    corpo = rede().json()
    por_id = {c["id"]: c for c in corpo["casos"]}
    assert corpo["caso_raiz"] == origem
    assert {i: c["nivel"] for i, c in por_id.items()} == {origem: 1, parecido: 4, vizinho: 4}
    assert all(c["valor"] is None for i, c in por_id.items() if i != origem)
    assert len([i for i in corpo["indicadores"] if i["tipo"] == "telefone"]) == 2


def test_raiz_prefere_mais_antigo_proprio_com_ligacao_exata(extrator, repo):  # noqa: F811
    extrator += [registro(), registro(), registro(telefone="+5583998120057", chave="novo@exemplo.com")]
    ids = [criar("citibank", RELATO_MARIA).json()["caso_id"] for _ in range(3)]
    for i, caso_id in enumerate(ids):
        repo.casos[caso_id]["criado_em"] = f"2026-11-{20 + i}T12:00:00+00:00"
    marcar_rede(repo, ids)
    assert rede().json()["caso_raiz"] == ids[0]


def test_raiz_sem_exatos_prefere_mais_recente_da_api(extrator, repo):  # noqa: F811
    extrator += [registro(telefone=f"+558399812005{i}", chave=f"k{i}@exemplo.com") for i in range(3)]
    ids = [criar("citibank", RELATO_MARIA).json()["caso_id"] for _ in range(3)]
    for i, caso_id in enumerate(ids):
        repo.casos[caso_id]["criado_em"] = f"2026-11-{20 + i}T12:00:00+00:00"
    repo.casos[ids[2]]["carga_ref"] = "LK-TESTE#01"
    marcar_rede(repo, ids)
    assert rede().json()["caso_raiz"] == ids[1]
