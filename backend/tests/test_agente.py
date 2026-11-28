"""Agente de detecção com a base fictícia em memória."""

from datetime import date, datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app import agente, casos, db
from app.main import app
from scripts.carregar_base import gravar, ler_base, montar_carga


@pytest.fixture
def cliente(repo, monkeypatch):
    gravar(repo, montar_carga(ler_base(), date(2026, 11, 28)))
    agente.resetar_simulacao()
    monkeypatch.setenv("DEMO_RESET_ATIVO", "1")
    return TestClient(app)


def enviar(cliente, **alteracoes):
    entrada = {"cliente_id": "citibank", "transacao_id": "teste", "valor": 100,
               "chave_destino": "novo@exemplo.com", "tipo_chave": "email"}
    return cliente.post("/transacoes", json={**entrada, **alteracoes})


def test_regras_comportamentais_e_limiar(cliente):
    assert enviar(cliente).json() == {"alerta": None}
    r = enviar(cliente, idade_cliente=60, destinatario_novo=True, valor=300, valor_medio=100,
               pix_ultima_hora=3).json()["alerta"]
    assert (r["risco"], r["score"], r["rede"]) == ("medio", 0.45, None)
    assert r["motivos"] == [
        "Cliente com 60 anos, perfil das vítimas", "Primeiro Pix para este destino",
        "Valor 3× acima do habitual", "3 Pix na última hora",
    ]
    assert enviar(cliente, idade_cliente=60, destinatario_novo=True, valor=299, valor_medio=100,
                  pix_ultima_hora=2).json() == {"alerta": None}


def test_chave_da_rede_conta_propria_e_teto(cliente):
    roteiro = agente._transacoes_demo()
    email = roteiro[1]
    r = enviar(cliente, chave_destino=email.chave_destino).json()["alerta"]
    assert (r["risco"], r["score"], r["rede"]) == ("medio", 0.6, "LK-07")
    assert r["motivos"][0] == "Chave de destino aparece em 1 relato da rede LK-07"
    conta = roteiro[3]
    r = enviar(cliente, chave_destino=conta.chave_destino, tipo_chave="aleatoria", idade_cliente=65,
               destinatario_novo=True, valor=4000, valor_medio=500, pix_ultima_hora=3).json()["alerta"]
    assert (r["risco"], r["score"], r["rede"]) == ("alto", 1.0, "LK-07")
    assert r["motivos"][0] == "Chave de destino aparece em 4 relatos da rede LK-07"
    assert r["motivos"][1:] == ["Destino é conta laranja no Citibank",
                                "Cliente com 65 anos, perfil das vítimas", "Primeiro Pix para este destino",
                                "Valor 8× acima do habitual", "3 Pix na última hora"]
    assert r["chave_mascarada"].startswith("Ag ")


def test_conta_sem_rede_e_telefone_de_vinculo(cliente, repo):
    repo.upsert_indicador("chave_pix", "email:conta@exemplo.com")
    repo.contas["email:conta@exemplo.com"] = "citibank"
    alerta = enviar(cliente, chave_destino="conta@exemplo.com", idade_cliente=60).json()["alerta"]
    assert (alerta["risco"], alerta["score"], alerta["rede"]) == ("medio", 0.4, None)
    assert alerta["motivos"] == ["Destino é conta laranja no Citibank", "Cliente com 60 anos, perfil das vítimas"]
    telefone = next(valor[9:] for tipo, valor in repo.indicadores if tipo == "telefone")
    alerta = enviar(cliente, chave_destino=telefone, tipo_chave="telefone").json()["alerta"]
    assert alerta["score"] == 0.6 and alerta["rede"]


def test_demo_seis_transacoes_e_fim(cliente):
    respostas = [cliente.post("/demo/simular").json() for _ in range(6)]
    assert [r["restantes"] for r in respostas] == [5, 4, 3, 2, 1, 0]
    assert [r["transacao"]["transacao_id"] for r in respostas] == [f"SIM-0{i}" for i in range(1, 7)]
    assert [r["alerta"]["risco"] if r["alerta"] else None for r in respostas] == [
        None, "alto", None, "alto", "medio", None,
    ]
    assert respostas[1]["alerta"]["rede"] == "LK-07"
    assert respostas[3]["alerta"]["rede"] == "LK-07"
    assert "Destino é conta laranja no Citibank" in respostas[3]["alerta"]["motivos"]
    assert respostas[4]["alerta"]["rede"] is None
    assert cliente.post("/demo/simular").json() == {"transacao": None, "alerta": None, "restantes": 0}
    assert len(cliente.get("/alertas", params={"cliente_id": "citibank"}).json()) == 3


def test_confirmar_cria_caso_e_decisao_e_idempotente(cliente, repo, monkeypatch):
    cliente.post("/demo/simular")
    alerta = cliente.post("/demo/simular").json()["alerta"]
    monkeypatch.setattr(casos, "extrair", lambda *a: pytest.fail("Não deve chamar a IA"))
    monkeypatch.setattr(casos, "_gerar_embedding", lambda *a: pytest.fail("Não deve gerar embedding"))
    corpo = {"cliente_id": "citibank", "analista": "  Ana  ", "decisao": "confirmar"}
    assert cliente.post(f"/alertas/{alerta['id']}/decisao", json={**corpo, "cliente_id": "inst_b"}).status_code == 404
    resposta = cliente.post(f"/alertas/{alerta['id']}/decisao", json=corpo)
    assert resposta.status_code == 200
    confirmado = resposta.json()
    assert confirmado["status"] == "confirmado" and confirmado["analista"] == "Ana"
    assert confirmado["decidido_em"] and confirmado["caso_id"]
    caso_id = confirmado["caso_id"]
    detalhe = cliente.get(f"/casos/{caso_id}", params={"cliente_id": "citibank"}).json()
    assert detalhe["rede"] == "LK-07" and detalhe["nome_vitima"] == "Rita M."
    assert detalhe["relato"] == (
        f"Detectado pelo Lookout: Pix de R$ 2.300 para {alerta['chave_mascarada']}. Sem relato da vítima."
    )
    assert detalhe["idade_vitima"] == 67 and detalhe["canal_entrada"] == "Lookout (automático)"
    assert detalhe["registro"]["contato"]["tipologia"] == "falsa_central"
    assert detalhe["registro"]["contato"]["roteiro_resumo"] == ""
    assert detalhe["registro"]["confianca"] == {
        "telefone": 0, "canal": 0, "tipologia": 1, "chave_pix": 1, "valor": 1, "data_hora": 1,
    }
    assert caso_id in [c["caso_id"] for c in cliente.get("/casos", params={"cliente_id": "citibank"}).json()]
    rede = cliente.get("/redes/LK-07", params={"cliente_id": "citibank"}).json()
    assert caso_id in [c["id"] for c in rede["casos"]]
    quantidade = len(repo.casos)
    assert cliente.post(f"/alertas/{alerta['id']}/decisao", json={**corpo, "decisao": "descartar"}).json() == confirmado
    assert len(repo.casos) == quantidade


def test_confirmar_sem_rede_mantem_confianca_da_tipologia_baixa(cliente):
    for _ in range(5):
        alerta = cliente.post("/demo/simular").json()["alerta"]
    assert alerta["rede"] is None
    resposta = cliente.post(f"/alertas/{alerta['id']}/decisao",
                            json={"cliente_id": "citibank", "analista": "Ana", "decisao": "confirmar"})
    assert resposta.status_code == 200
    caso_id = resposta.json()["caso_id"]
    detalhe = cliente.get(f"/casos/{caso_id}", params={"cliente_id": "citibank"}).json()
    assert detalhe["registro"]["contato"]["tipologia"] == "outro"
    assert detalhe["registro"]["confianca"]["tipologia"] == 0
    assert "Pix de R$ 4.000" in detalhe["relato"]


def test_descartar_privacidade_validacao_e_reset(cliente, repo, monkeypatch):
    for _ in range(4):
        resposta = cliente.post("/demo/simular").json()
    alerta = resposta["alerta"]
    assert cliente.get("/alertas", params={"cliente_id": "inst_b"}).json() == []
    assert cliente.get("/alertas", params={"cliente_id": "invalido"}).status_code == 422
    assert enviar(cliente, cliente_id="invalido").status_code == 422
    corpo = {"cliente_id": "citibank", "analista": "Ana", "decisao": "descartar"}
    assert cliente.post("/alertas/invalido/decisao", json=corpo).status_code == 404
    assert cliente.post(f"/alertas/{alerta['id']}/decisao", json={**corpo, "analista": " "}).status_code == 422
    quantidade = len(repo.casos)
    descartado = cliente.post(f"/alertas/{alerta['id']}/decisao", json=corpo).json()
    assert descartado["status"] == "descartado" and descartado["caso_id"] is None
    assert len(repo.casos) == quantidade
    monkeypatch.setenv("DEMO_RESET_ATIVO", "0")
    assert cliente.post("/demo/simular").status_code == 404
    assert cliente.post("/demo/reset").status_code == 404
    monkeypatch.setenv("DEMO_RESET_ATIVO", "1")
    assert cliente.post("/demo/reset").json() == {"ok": True}
    assert cliente.get("/alertas", params={"cliente_id": "citibank"}).json() == []
    assert cliente.post("/demo/simular").json()["transacao"]["transacao_id"] == "SIM-01"


def test_lista_alertas_prioriza_novos_antes_do_limite(cliente, repo):
    transacao = {"cliente_id": "citibank", "transacao_id": "teste", "valor": 1,
                 "chave_destino": "novo@exemplo.com", "tipo_chave": "email",
                 "quando": datetime(2026, 11, 28, tzinfo=timezone.utc).isoformat()}
    for i in range(102):
        alerta = repo.inserir_alerta({"cliente_id": "citibank", "risco": "medio", "score": 0.4,
                                      "rede": None, "motivos": [], "transacao": transacao})
        alerta["criado_em"] = f"2026-11-{1 + i // 24:02d}T{i % 24:02d}:00:00+00:00"
        if i != 0:
            alerta["status"] = "descartado"
    alertas = cliente.get("/alertas", params={"cliente_id": "citibank"}).json()
    assert len(alertas) == 100 and alertas[0]["status"] == "novo"
    assert all(a["status"] == "descartado" for a in alertas[1:])
