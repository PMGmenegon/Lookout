"""GET /redes/{id}/acoes e POST /acoes/{id}/execucoes com banco em memória. Só dados fictícios."""

from test_casos import RELATO_JOAO, RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401
from test_redes import cadeia  # noqa: F401


def acoes(caso_id, cliente_id="fintech_a"):
    return cliente.get(f"/redes/{caso_id}/acoes", params={"cliente_id": cliente_id})


def executar(acao_id, caso_id, passos, cliente_id="fintech_a", analista="Ana Ribeiro"):
    corpo = {"caso_id": caso_id, "cliente_id": cliente_id, "analista": analista, "passos_marcados": passos}
    return cliente.post(f"/acoes/{acao_id}/execucoes", json=corpo)


def test_acoes_sem_conta_laranja(cadeia):  # noqa: F811
    r = acoes(cadeia["origem"])
    assert r.status_code == 200
    lista = r.json()
    assert [a["id"] for a in lista] == ["med", "pix", "push", "dict", "rc6", "policia", "operadora"]
    por_id = {a["id"]: a for a in lista}
    assert por_id["dict"]["titulo"] == "Marcar 3 chaves da rede no DICT"
    assert por_id["operadora"]["titulo"] == "Pedir às operadoras a derrubada de 3 números"
    assert por_id["pix"]["documento"] == {"tela": "pix"}
    assert "R$ 3.500" in por_id["med"]["porque"]
    assert "4 casos, 1 da Fintech A (R$ 3.500) e 3 de outras instituições" in por_id["policia"]["porque"]
    assert all(a["passos"] and a["base"] for a in lista)


def test_acoes_com_conta_laranja_do_cliente(cadeia, repo):  # noqa: F811
    repo.contas["email:b@exemplo.com"] = "fintech_a"  # conta da Fintech A que recebeu de vítimas de outra instituição
    por_id = {a["id"]: a for a in acoes(cadeia["origem"]).json()}
    assert por_id["bloqueio"]["titulo"] == "Bloqueio cautelar de 1 conta laranja na Fintech A"
    assert por_id["bloqueio"]["porque"] == "Receberam R$ 7.000 de 2 vítimas da rede."
    assert "coaf" in por_id


def test_acoes_nao_vazam_dados(cadeia):  # noqa: F811
    r = acoes(cadeia["origem"])
    for proibido in (RELATO_JOAO, RELATO_MARIA, "+5583998120051", "b@exemplo.com", "Fintech B"):
        assert proibido not in r.text


def test_caso_sozinho_tem_acoes_basicas(extrator):  # noqa: F811
    extrator.append(registro())
    caso = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    assert [a["id"] for a in acoes(caso).json()] == ["med", "pix", "push", "dict", "policia", "operadora"]


def test_registrar_execucao(cadeia, repo):  # noqa: F811
    r = executar("med", cadeia["origem"], [True, True, False, True])
    assert r.status_code == 201
    corpo = r.json()
    assert (corpo["acao_id"], corpo["analista"]) == ("med", "Ana Ribeiro")
    assert corpo["passos_marcados"] == [True, True, False, True] and corpo["executada_em"]
    assert repo.execucoes[0]["rede_caso"] == cadeia["origem"] and repo.execucoes[0]["cliente_id"] == "fintech_a"


def test_execucao_invalida(cadeia, repo):  # noqa: F811
    assert executar("nao_existe", cadeia["origem"], [True]).status_code == 422
    assert executar("med", cadeia["origem"], [True]).status_code == 422  # número de passos errado
    assert executar("coaf", cadeia["origem"], [True] * 4).status_code == 422  # rede sem conta laranja
    assert executar("med", cadeia["origem"], [True] * 4, cliente_id="fintech_b").status_code == 404
    assert executar("med", cadeia["origem"], [True] * 4, analista="").status_code == 422
    assert executar("med", cadeia["origem"], [True] * 4, cliente_id="banco_x").status_code == 422
    assert repo.execucoes == []


def test_acoes_de_outro_cliente_e_404(cadeia):  # noqa: F811
    assert acoes(cadeia["origem"], "fintech_b").status_code == 404
