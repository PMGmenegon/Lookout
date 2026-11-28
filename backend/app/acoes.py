"""Playbooks de contenção: modelos fixos preenchidos com os números da rede, sem LLM (Pessoa 2).

Nenhuma ação chama sistema externo. O Lookout prepara documento e checklist; quem executa é o cliente.
"""

from datetime import datetime, timezone

from app import casos, db, redes
from app.schemas import Acao, Execucao, Rede, RegistroCaso


class AcaoInvalida(Exception):
    pass


def reais(valor: float) -> str:
    return "R$ " + f"{valor:,.0f}".replace(",", ".")


def _n(n: int, um: str, varios: str) -> str:
    return f"{n} {um if n == 1 else varios}"


def fatos(rede: Rede, cliente_id: str) -> dict:
    """Números da rede, calculados em Python. Valores só de casos próprios ou de contas próprias."""
    proprios = [c for c in rede.casos if c.proprio]
    chaves = [i for i in rede.indicadores if i.tipo == "chave_pix"]
    contas = [i for i in chaves if i.conta_propria]
    ids_contas = {i.id for i in contas}
    laranja = [c for c in rede.casos if c.chave_id in ids_contas]
    # O que entrou numa conta do próprio cliente é dado dele, mesmo que a vítima seja de outra instituição.
    linhas = db.repo.obter_casos([c.id for c in laranja])
    recebido = sum(RegistroCaso.model_validate(l["registro"]).dinheiro.valor or 0 for l in linhas)
    return {
        "cliente": casos.CLIENTES[cliente_id],
        "origem": next(c for c in rede.casos if c.id == rede.caso_origem),
        "proprios": proprios,
        "total_proprio": sum(c.valor or 0 for c in proprios),
        "outros": len(rede.casos) - len(proprios),
        "telefones": [i for i in rede.indicadores if i.tipo == "telefone"],
        "chaves": chaves,
        "contas": contas,
        "laranja": laranja,
        "recebido": recebido,
    }


def _por_indicador(rede: Rede, indicadores, campo: str) -> str:
    linhas = []
    for i in indicadores:
        n = len([c for c in rede.casos if getattr(c, campo) == i.id])
        linhas.append(f"{i.label}  · {_n(n, 'caso', 'casos')}")
    return "\n".join(linhas) or "Nenhum indicador na rede."


def montar_acoes(caso_id: str, cliente_id: str) -> list[Acao]:
    """Fluxo do GET /redes/{caso_id}/acoes."""
    rede = redes.montar_rede(caso_id, cliente_id)
    f = fatos(rede, cliente_id)
    cli, origem = f["cliente"], f["origem"]
    n_casos, n_tel, n_ch, n_contas = len(rede.casos), len(f["telefones"]), len(f["chaves"]), len(f["contas"])
    chave = next((i.label for i in f["chaves"] if i.id == origem.chave_id), "chave não informada")
    valor = reais(origem.valor) if origem.valor else "valor não informado"
    contas_txt = ", ".join(i.label for i in f["contas"])
    resumo_rede = (
        f"{_n(n_casos, 'caso', 'casos')}, {len(f['proprios'])} da {cli} ({reais(f['total_proprio'])}) "
        f"e {f['outros']} de outras instituições"
    )
    p = lambda *pares: [{"texto": t, "sistema": s} for t, s in pares]  # noqa: E731

    acoes = []
    if n_contas:
        recebido, n_lar = reais(f["recebido"]), _n(len(f["laranja"]), "vítima", "vítimas")
        acoes.append(dict(
            id="bloqueio", grupo="micro", efeito="contas", disponibilidade="hoje",
            titulo=f"Bloqueio cautelar de {_n(n_contas, 'conta laranja', 'contas laranja')} na {cli}",
            porque=f"Receberam {recebido} de {n_lar} da rede.",
            quem="Analista de fraude + PLD", prazo="Agora",
            base="Regulamento do Pix (Res. BCB nº 1/2020): bloqueio cautelar",
            passos=p(("Abrir as contas e conferir saldo e entradas recentes", "Backoffice"),
                     ("Aplicar bloqueio cautelar dos valores ligados aos casos", "Core bancário"),
                     ("Suspender novas chaves Pix nas contas", f"DICT · canal da {cli}"),
                     ("Abrir caso de PLD com o dossiê anexado", "Sistema de PLD")),
            documento={"titulo": "Parecer de bloqueio", "corpo": (
                f"Rede {rede.id} · {rede.titulo}\nContas: {contas_txt}\n"
                f"Indício: receberam {recebido} de {n_lar} da rede.\n"
                "Decisão: bloqueio cautelar e encaminhamento a PLD.")},
        ))
    acoes.append(dict(
        id="med", grupo="micro", efeito="med", disponibilidade="hoje",
        titulo="Abrir MED para o caso de origem",
        porque=f"Pix de {valor} para {chave}. Quanto antes a notificação, maior a chance de achar saldo.",
        quem="Analista de fraude", prazo="Até 80 dias, ideal hoje", base="MED (Res. BCB nº 1/2020) e MED 2.0",
        passos=p(("Registrar a contestação com o relato e a ficha do Lookout", "Fila MED"),
                 ("Enviar notificação de infração à instituição recebedora", f"DICT · canal da {cli}"),
                 ("Acompanhar a análise da recebedora (até 7 dias)", "Fila MED"),
                 ("Avisar a vítima do protocolo e do prazo", "Atendimento")),
        documento={"titulo": "Resumo da notificação", "corpo": (
            f"Tipo: fraude · {origem.tipologia.value.replace('_', ' ')}\nValor: {valor} · {origem.dia:%d/%m}\n"
            f"Chave recebedora: {chave}\nContexto: caso ligado à rede {rede.id} ({resumo_rede}).\n"
            "Evidência: relato do cliente, ficha estruturada, indicadores em comum.")},
    ))
    acoes.append(dict(
        id="pix", grupo="micro", efeito="pix", disponibilidade="roadmap",
        titulo="Alerta na hora do Pix para chaves da rede",
        porque=f"Quem tentar pagar uma das {_n(n_ch, 'chave', 'chaves')} da rede vê um aviso e o Pix espera 30 minutos.",
        quem="Time do motor antifraude", prazo="Hoje", base="Política antifraude interna",
        passos=p((f"Importar a lista de {_n(n_ch, 'chave', 'chaves')} do Lookout", "Motor antifraude"),
                 ("Criar regra: chave da rede → aviso + espera de 30 min", "Motor antifraude"),
                 ("Validar o texto do aviso com Jurídico e UX", "Comunicação"),
                 ("Acompanhar falsos positivos na primeira semana", "Painel do motor")),
        documento={"tela": "pix"},
    ))
    acoes.append(dict(
        id="push", grupo="micro", efeito="push", disponibilidade="roadmap",
        titulo="Aviso preventivo para clientes no perfil-alvo",
        porque="Mensagem curta, sem link e sem pedir dados, para quem tem o perfil das vítimas da rede.",
        quem="Comunicação + Fraude", prazo="Antes do horário de pico", base="Política de comunicação ao cliente",
        passos=p(("Segmentar a base pelo perfil das vítimas da rede", "CRM"),
                 ("Aprovar o texto com Jurídico (sem link, sem pedir dados)", "Comunicação"),
                 ("Agendar o envio antes do horário de pico dos golpes", "Push e in-app"),
                 ("Medir quantos clientes relatam contato da quadrilha depois do aviso", "Lookout")),
        documento={"tela": "push"},
    ))
    acoes.append(dict(
        id="dict", grupo="macro", efeito="chaves", disponibilidade="hoje",
        titulo=f"Marcar {_n(n_ch, 'chave', 'chaves')} da rede no DICT",
        porque="Com a marcação, outras instituições veem o risco na consulta da chave, antes do Pix.",
        quem=f"Analista aprova · {cli} envia", prazo="Hoje", base="Regulamento do Pix: marcação de fraude no DICT",
        passos=p(("Revisar a evidência de cada chave (casos e datas)", "Lookout"),
                 ("Gerar o arquivo de marcação no formato do DICT", "Lookout"),
                 (f"Enviar as marcações pelo canal DICT da {cli}", f"DICT · canal da {cli}"),
                 ("Guardar o protocolo de cada marcação", "Lookout")),
        documento={"titulo": f"Marcações · rede {rede.id}", "corpo": _por_indicador(rede, f["chaves"], "chave_id")},
    ))
    if f["outros"]:
        tels = "\n".join("  " + i.label for i in f["telefones"])
        acoes.append(dict(
            id="rc6", grupo="macro", efeito="inst", disponibilidade="hoje",
            titulo="Compartilhar indícios com as outras instituições afetadas",
            porque=f"Números, chaves e roteiro, sem dados das vítimas da {cli}. Cada instituição liga os próprios casos.",
            quem=f"Fraude da {cli}", prazo="Até 24h", base="Resolução Conjunta nº 6/2023 (compartilhamento de indícios)",
            passos=p(("Montar o pacote: números, chaves e roteiro resumido", "Lookout"),
                     (f"Retirar dados pessoais das vítimas da {cli}", "Lookout"),
                     ("Enviar pela solução de compartilhamento da RC6", "Plataforma RC6"),
                     ("Registrar o envio e o retorno de cada instituição", "Lookout")),
            documento={"titulo": "Pacote de indícios", "corpo": (
                f"Rede {rede.id} · {rede.titulo}\nNúmeros ({n_tel}):\n{tels}\nChaves: {n_ch} (ver marcações)\n"
                f"Roteiro: {rede.roteiro_resumo}\nSem dados pessoais de vítimas.")},
        ))
    if n_contas:
        acoes.append(dict(
            id="coaf", grupo="macro", efeito="coaf", disponibilidade="hoje",
            titulo="Comunicar as contas laranja ao COAF",
            porque="Contas de clientes seus movimentaram dinheiro de golpe. A comunicação é obrigação de PLD.",
            quem="Diretoria de PLD", prazo="Conforme política de PLD", base="Lei 9.613/1998 e Circular BCB nº 3.978/2020",
            passos=p(("PLD analisa as contas e o histórico dos titulares", "Sistema de PLD"),
                     ("Redigir a comunicação com os indícios do dossiê", "Sistema de PLD"),
                     ("Registrar a comunicação no Siscoaf", "Siscoaf"),
                     ("Não avisar os titulares (sigilo da comunicação)", "PLD")),
            documento={"titulo": "Rascunho da comunicação", "corpo": (
                f"Operações atípicas em {_n(n_contas, 'conta', 'contas')}: {contas_txt}.\n"
                f"Recebimento de {_n(len(f['laranja']), 'Pix', 'Pix')} de vítimas de golpe, total {reais(f['recebido'])}.\n"
                f"Contas ligadas à rede {rede.id} por indicadores em comum.\nAnexo: dossiê Lookout {rede.id}.")},
        ))
    acoes.append(dict(
        id="policia", grupo="macro", efeito="policia", disponibilidade="roadmap",
        titulo="Levar a rede à polícia e ao Ministério Público",
        porque=f"Sozinho, cada caso é pequeno. Juntos, são {resumo_rede}, o que muda a prioridade da investigação.",
        quem=f"Jurídico da {cli}", prazo="Esta semana", base="Notícia-crime; quebra de sigilo só por ordem judicial",
        passos=p((f"Orientar as vítimas da {cli} a registrar boletim de ocorrência", "Atendimento"),
                 ("Consolidar o relatório de inteligência da rede", "Lookout"),
                 ("Jurídico envia à delegacia de crimes cibernéticos", "Jurídico"),
                 ("Responder ofícios e ordens judiciais com o dossiê", "Jurídico")),
        documento={"titulo": "Relatório de inteligência", "corpo": (
            f"Rede {rede.id}: {resumo_rede}.\nPadrão: {rede.roteiro_resumo}\n"
            f"Indicadores: {_n(n_tel, 'número', 'números')}, {_n(n_ch, 'chave', 'chaves')}, "
            f"{_n(n_contas, 'conta', 'contas')} na {cli}.\n"
            "Pedido: investigação e, se cabível, quebra de sigilo das contas e linhas.")},
    ))
    if n_tel:
        acoes.append(dict(
            id="operadora", grupo="macro", efeito="tels", disponibilidade="roadmap",
            titulo=f"Pedir às operadoras a derrubada de {_n(n_tel, 'número', 'números')}",
            porque="O número é o que a quadrilha mais repete. Derrubá-lo corta o contato com as próximas vítimas.",
            quem="Fraude + operadoras", prazo="Roadmap", base="Acordos de cooperação com operadoras",
            passos=p(("Gerar a lista de números com a evidência", "Lookout"),
                     ("Enviar pelo canal de cooperação com as operadoras", "Parceria"),
                     ("Acompanhar o retorno de cada número", "Lookout")),
            documento={"titulo": "Lista de números", "corpo": _por_indicador(rede, f["telefones"], "telefone_id")},
        ))
    return [Acao.model_validate(a) for a in acoes]


def registrar_execucao(acao_id: str, caso_id: str, cliente_id: str, analista: str, passos: list[bool]) -> Execucao:
    """Fluxo do POST /acoes/{acao_id}/execucoes: só grava o registro de decisões."""
    acao = next((a for a in montar_acoes(caso_id, cliente_id) if a.id == acao_id), None)
    if acao is None or len(passos) != len(acao.passos):
        raise AcaoInvalida
    linha = db.repo.inserir_execucao(
        {"rede_caso": caso_id, "acao_id": acao_id, "cliente_id": cliente_id, "analista": analista, "passos": passos}
    )
    quando = linha.get("executada_em") or datetime.now(timezone.utc).isoformat()
    return Execucao(acao_id=acao_id, analista=analista, executada_em=quando, passos_marcados=passos)
