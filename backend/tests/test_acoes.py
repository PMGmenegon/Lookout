"""Ações e execuções com banco em memória. Só dados fictícios."""

from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401
from test_redes import CODIGO, cadeia, marcar_rede  # noqa: F401


def acoes(codigo=CODIGO, cliente_id="citibank"):
    return cliente.get(f"/redes/{codigo}/acoes", params={"cliente_id": cliente_id})


def executar(acao_id, passos, codigo=CODIGO, cliente_id="citibank", analista="Ana Ribeiro"):
    corpo = {"rede": codigo, "cliente_id": cliente_id, "analista": analista, "passos": passos}
    return cliente.post(f"/acoes/{acao_id}/execucoes", json=corpo)


def test_acoes_sem_conta_laranja(cadeia):  # noqa: F811
    r = acoes()
    assert r.status_code == 200
    lista = r.json()
    assert [a["id"] for a in lista] == ["med", "pix", "push", "dict", "rc6", "policia", "tels"]
    por_id = {a["id"]: a for a in lista}
    assert por_id["pix"]["tela"] == "pix" and por_id["pix"]["documento"]
    assert "R$ 3.500" in por_id["med"]["porque"]
    assert all(a["passos"] and a["base"] for a in lista)


def test_acoes_com_conta_laranja_do_cliente(cadeia, repo):  # noqa: F811
    repo.contas["email:b@exemplo.com"] = "citibank"
    por_id = {a["id"]: a for a in acoes().json()}
    assert "1 conta laranja" in por_id["bloqueio"]["titulo"]
    assert por_id["bloqueio"]["porque"] == "Receberam R$ 7.000 de 2 vítimas da rede."
    assert "coaf" in por_id


def test_acoes_nao_vazam_dados(cadeia):  # noqa: F811
    r = acoes()
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Instituição B"):
        assert proibido not in r.text


def test_caso_sozinho_tem_acoes_basicas(extrator, repo):  # noqa: F811
    extrator.append(registro())
    caso = criar("citibank", RELATO_MARIA).json()["caso_id"]
    marcar_rede(repo, [caso])
    assert [a["id"] for a in acoes().json()] == ["med", "pix", "push", "dict", "policia", "tels"]


def test_registrar_execucao(cadeia, repo):  # noqa: F811
    assert executar("med", [True, True, False, True]).status_code == 422
    r = executar("med", [True] * 4)
    assert r.status_code == 201
    corpo = r.json()
    assert (corpo["acao_id"], corpo["analista"], corpo["rede"]) == ("med", "Ana Ribeiro", CODIGO)
    assert corpo["executada_em"]
    assert executar("med", [True] * 4).json()["id"] == corpo["id"]
    assert len(repo.execucoes) == 1


def test_execucao_invalida(cadeia, repo):  # noqa: F811
    assert executar("nao_existe", [True]).status_code == 422
    assert executar("med", [True]).status_code == 422
    assert executar("coaf", [True] * 4).status_code == 422
    assert executar("med", [True] * 4, codigo="inexistente").status_code == 404
    assert executar("med", [True] * 4, analista="").status_code == 422
    assert executar("med", [True] * 4, cliente_id="banco_x").status_code == 422
    assert repo.execucoes == []


def test_acoes_para_outro_cliente(cadeia):  # noqa: F811
    assert acoes(cliente_id="inst_b").status_code == 200
