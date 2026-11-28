"""Detecção de transações e decisões do analista."""

from collections import Counter
from datetime import datetime
from threading import Lock

from app import casos, db
from app.acoes import reais
from app.ia.extracao import FUSO
from app.ia.normalizacao import chave_de_vinculo
from app.schemas import Alerta, Confianca, Contato, Dinheiro, RegistroCaso, TransacaoEntrada

_cursor = 0
_roteiro = None
_simulacao_lock = Lock()
_decisao_lock = Lock()


class AlertaNaoEncontrado(Exception):
    pass


def _montar_alerta(linha):
    transacao = TransacaoEntrada.model_validate(linha["transacao"])
    return Alerta(
        id=linha["id"], criado_em=linha["criado_em"], status=linha["status"], risco=linha["risco"],
        score=linha["score"], rede=linha.get("rede"), motivos=linha["motivos"],
        cliente_nome=transacao.nome_cliente, cliente_idade=transacao.idade_cliente, valor=transacao.valor,
        chave_mascarada=casos.mascarar_chave(transacao.chave_destino) or "",
        quando=transacao.quando, caso_id=linha.get("caso_id"), analista=linha.get("analista"),
        decidido_em=linha.get("decidido_em"),
    )


def processar(transacao: TransacaoEntrada) -> Alerta | None:
    if transacao.quando is None:
        transacao = transacao.model_copy(update={"quando": datetime.now(FUSO)})
    vinculo = chave_de_vinculo(transacao.chave_destino, transacao.tipo_chave)
    tipo = "telefone" if transacao.tipo_chave == "telefone" else "chave_pix"
    indicador = db.repo.indicador_com_casos(tipo, vinculo) if vinculo else None
    score, motivos, rede = 0.0, [], None
    if indicador:
        redes = Counter(c["rede_codigo"] for c in indicador["casos"] if c.get("rede_codigo"))
        if redes:
            rede, n = redes.most_common(1)[0]
            score += 0.6
            motivos.append(f"Chave de destino aparece em {n} {'relato' if n == 1 else 'relatos'} da rede {rede}")
        if indicador.get("conta_cliente_id") == transacao.cliente_id:
            score += 0.3
            motivos.append(f"Destino é conta laranja no {casos.CLIENTES[transacao.cliente_id]}")
    if transacao.idade_cliente is not None and transacao.idade_cliente >= 60:
        score += 0.1
        motivos.append(f"Cliente com {transacao.idade_cliente} anos, perfil das vítimas")
    if transacao.destinatario_novo:
        score += 0.1
        motivos.append("Primeiro Pix para este destino")
    if transacao.valor_medio is not None and transacao.valor_medio > 0 and transacao.valor >= 3 * transacao.valor_medio:
        score += 0.15
        motivos.append(f"Valor {round(transacao.valor / transacao.valor_medio)}× acima do habitual")
    if transacao.pix_ultima_hora >= 3:
        score += 0.1
        motivos.append(f"{transacao.pix_ultima_hora} Pix na última hora")
    score = round(min(score, 1.0), 2)
    if score < 0.4:
        return None
    linha = db.repo.inserir_alerta({
        "cliente_id": transacao.cliente_id, "risco": "alto" if score >= 0.7 else "medio", "score": score,
        "rede": rede, "motivos": motivos, "transacao": transacao.model_dump(mode="json"),
    })
    return _montar_alerta(linha)


def listar(cliente_id: str) -> list[Alerta]:
    return [_montar_alerta(linha) for linha in db.repo.listar_alertas(cliente_id)]


def decidir(alerta_id: str, cliente_id: str, analista: str, decisao: str) -> Alerta:
    with _decisao_lock:
        linha = db.repo.obter_alerta(alerta_id)
        if not linha or linha["cliente_id"] != cliente_id:
            raise AlertaNaoEncontrado
        if linha["status"] != "novo":
            return _montar_alerta(linha)
        campos = {"status": "confirmado" if decisao == "confirmar" else "descartado",
                  "analista": analista, "decidido_em": datetime.now(FUSO).isoformat()}
        if decisao == "confirmar":
            transacao = TransacaoEntrada.model_validate(linha["transacao"])
            rede = next((r for r in db.repo.listar_redes() if r["codigo"] == linha.get("rede")), None)
            registro = RegistroCaso(
                contato=Contato(tipologia=rede["tipologia"] if rede else "outro", canal="desconhecido",
                                roteiro_resumo=""),
                dinheiro=Dinheiro(chave_pix=transacao.chave_destino, tipo_chave=transacao.tipo_chave,
                                  valor=transacao.valor, data_hora=transacao.quando),
                confianca=Confianca(tipologia=1.0 if rede else 0.0, chave_pix=1.0, valor=1.0, data_hora=1.0),
            )
            relato = (f"Detectado pelo Lookout: Pix de {reais(transacao.valor)} para "
                      f"{casos.mascarar_chave(transacao.chave_destino)}. Sem relato da vítima.")
            caso = casos.criar_caso_de_registro(cliente_id, relato, registro, transacao.nome_cliente,
                                                  transacao.idade_cliente, "Lookout (automático)")
            campos["caso_id"] = caso.caso_id
        return _montar_alerta(db.repo.atualizar_alerta(alerta_id, campos))


def _transacoes_demo():
    from scripts.carregar_base import ler_base

    dados = ler_base()
    casos_rede = [c for c in dados["casos"] if c["rede"] == "LK-07"]

    def chave(tipo):
        candidatos = [c for c in casos_rede if c["registro"]["dinheiro"]["tipo_chave"] == tipo]
        recente = max(candidatos, key=lambda c: (-c["dias_atras"], c["hora"], c["minuto"]))
        return recente["registro"]["dinheiro"]["chave_pix"]

    cliente = dados["cliente"]["id"]
    comum = {"cliente_id": cliente, "quando": datetime.now(FUSO)}
    return [
        TransacaoEntrada(**comum, transacao_id="SIM-01", nome_cliente="Paulo R.", idade_cliente=35,
                          valor=120, chave_destino="novo1@exemplo.com", tipo_chave="email", destinatario_novo=True),
        TransacaoEntrada(**comum, transacao_id="SIM-02", nome_cliente="Rita M.", idade_cliente=67,
                          valor=2300, chave_destino=chave("email"), tipo_chave="email", destinatario_novo=True,
                          valor_medio=400),
        TransacaoEntrada(**comum, transacao_id="SIM-03", nome_cliente="Jorge A.", idade_cliente=40,
                          valor=80, chave_destino="novo3@exemplo.com", tipo_chave="email"),
        TransacaoEntrada(**comum, transacao_id="SIM-04", nome_cliente="Jorge A.", idade_cliente=58,
                          valor=1900, chave_destino=chave("conta"), tipo_chave="aleatoria"),
        TransacaoEntrada(**comum, transacao_id="SIM-05", nome_cliente="Irene G.", idade_cliente=71,
                          valor=4000, chave_destino="novo5@exemplo.com", tipo_chave="email",
                          destinatario_novo=True, valor_medio=500, pix_ultima_hora=3),
        TransacaoEntrada(**comum, transacao_id="SIM-06", nome_cliente="Paulo R.", idade_cliente=35,
                          valor=45, chave_destino="novo6@exemplo.com", tipo_chave="email"),
    ]


def simular(validar_cliente):
    global _cursor, _roteiro
    with _simulacao_lock:
        if _roteiro is None:
            _roteiro = _transacoes_demo()
        if _cursor >= len(_roteiro):
            return {"transacao": None, "alerta": None, "restantes": 0}
        transacao = _roteiro[_cursor]
        validar_cliente(transacao.cliente_id)
        alerta = processar(transacao)
        _cursor += 1
        return {"transacao": transacao, "alerta": alerta, "restantes": len(_roteiro) - _cursor}


def resetar_simulacao():
    global _cursor, _roteiro
    with _simulacao_lock:
        _cursor, _roteiro = 0, None
