"""Dossiê da rede: os números saem do Python; o Gemini só reescreve o texto (Pessoa 2).

Se o Gemini falhar ou mudar algum número, o dossiê sai com o texto fixo. Nunca erro 500.
"""

import json
import logging
import os
import re

from app import redes
from app.acoes import _n, fatos, reais
from app.schemas import Dossie, Insight

log = logging.getLogger(__name__)

TIMEOUT_MS = 8000  # a tela não espera mais que isso pelo texto; depois sai o texto fixo
LIMITES = [
    "As ligações por roteiro são por semelhança de texto e precisam de revisão do analista.",
    "Valores e idades cobrem só os casos do próprio cliente; os de outras instituições não são compartilhados.",
    "O dossiê apoia a decisão do analista; não substitui a análise de PLD nem a do jurídico.",
]
PROMPT = (
    "Você revisa dossiês de fraude em português para um analista. Deixe a conclusão e cada item claros e diretos, "
    "em 1 ou 2 frases cada, mudando o mínimo possível e sem alterar o sentido de nenhuma afirmação. Use somente os números que já estão no texto original de cada item, "
    "sem calcular, arredondar nem inventar nada. Devolva JSON no formato "
    '{"conclusao": "...", "textos": ["...", "..."]}, com um texto por item, na mesma ordem.'
)


def _media(casos) -> float:
    return sum(c.valor for c in casos) / len(casos)


def _insights(rede, f) -> list[Insight]:
    """Texto fixo, com os números calculados aqui. Só entra o insight que tem dado para sustentá-lo."""
    cli, lista = f["cliente"], []
    exatos = [c for c in rede.casos if c.nivel < 4]
    so_roteiro = [c for c in rede.casos if c.nivel == 4]
    scores = {r.b if r.a == rede.caso_raiz else r.a: r.score for r in rede.roteiros
              if rede.caso_raiz in (r.a, r.b)}
    diretos = [c for c in so_roteiro if c.id in scores]
    indicadores = f"{_n(len(f['telefones']), 'número', 'números')} e {_n(len(f['chaves']), 'chave', 'chaves')} em comum"
    if len(exatos) == 1 and diretos:
        # O caso de origem não tem telefone nem chave conhecidos: entrou só pelo roteiro.
        maior = round(max(scores[c.id] for c in diretos) * 100)
        lista.append(Insight(
            texto=(
                f"É uma única operação, não {len(rede.casos)} golpes soltos. Este caso usa telefone e chave novos, mas o "
                f"roteiro é o mesmo de {_n(len(diretos), 'caso', 'casos')} da rede (até {maior}% de similaridade); "
                f"os {len(so_roteiro)} casos já conhecidos se ligam por {indicadores}."
            ),
            confianca="media", rotulo="Confiança média: ligação só pelo roteiro", evidencias=[c.id for c in diretos],
        ))
    elif len(rede.casos) > 1:
        texto = (
            f"É uma única operação, não {len(rede.casos)} golpes soltos. "
            f"{_n(len(exatos), 'caso se liga', 'casos se ligam')} por {indicadores}"
        )
        if so_roteiro:
            sims = ", ".join(f"{round(scores[c.id] * 100)}%" for c in diretos)
            texto += f"; {_n(len(so_roteiro), 'outro entra', 'outros entram')} só pelo roteiro"
            if sims:
                texto += f" ({sims} de similaridade)"
        lista.append(Insight(texto=texto + ".", confianca="alta", evidencias=[c.id for c in exatos]))
    if f["contas"]:
        lista.append(Insight(
            texto=(
                f"{_n(len(f['laranja']), 'vítima pagou', 'vítimas pagaram')} para "
                f"{_n(len(f['contas']), 'conta aberta', 'contas abertas')} na própria {cli}, que "
                f"{'recebeu' if len(f['contas']) == 1 else 'receberam'} {reais(f['recebido'])}. "
                "São contas laranja dentro de casa."
            ),
            confianca="media", rotulo="Confiança média: confirmar com PLD", evidencias=[c.id for c in f["laranja"]],
        ))
    com_valor = sorted((c for c in f["proprios"] if c.valor), key=lambda c: c.criado_em)
    if len(com_valor) >= 4:
        meio = len(com_valor) // 2
        antes, depois = _media(com_valor[:meio]), _media(com_valor[meio:])
        if depois > antes:
            lista.append(Insight(
                texto=(
                    f"A quadrilha está escalando. Nos casos da {cli}, o ticket médio foi de {reais(antes)} "
                    f"na primeira metade para {reais(depois)} na segunda."
                ),
                confianca="alta", evidencias=[c.id for c in com_valor[meio:]],
            ))
    idades = [c.idade_vitima for c in f["proprios"] if c.idade_vitima]
    if len(idades) >= 2:
        horas = [c.criado_em.hour for c in rede.casos]
        lista.append(Insight(
            texto=(
                f"O alvo tem perfil claro: nas {len(idades)} vítimas da {cli} com idade informada, de {min(idades)} "
                f"a {max(idades)} anos; os contatos da rede acontecem entre {min(horas)}h e {max(horas)}h."
            ),
            confianca="media", rotulo="Confiança média: base pequena", evidencias=[c.id for c in f["proprios"]],
        ))
    if len(f["proprios"]) >= 2:
        primeiro = min(c.criado_em.date() for c in f["proprios"])
        depois = [c for c in f["proprios"] if c.criado_em.date() > primeiro]
        if depois:
            lista.append(Insight(
                texto=(
                    f"{len(depois)} das {len(f['proprios'])} vítimas da {cli} caíram depois que a própria {cli} recebeu "
                    f"o primeiro relato da rede, em {primeiro:%d/%m}. Com os casos ligados naquele dia, elas poderiam "
                    "ter sido avisadas."
                ),
                confianca="hipotese", evidencias=[c.id for c in depois],
            ))
    return lista


def _conclusao(rede, f) -> str:
    if len(rede.casos) == 1:
        return "Este caso ainda não está ligado a nenhum outro. Não há rede para analisar."
    return (
        f"A rede {rede.codigo} reúne {len(rede.casos)} casos: {len(f['proprios'])} da {f['cliente']}, que somam "
        f"{reais(f['total_proprio'])}, e {f['outros']} de outras instituições."
    )


def _numeros(texto: str) -> set[str]:
    return set(re.findall(r"\d+(?:[.,]\d+)*", texto))


def _chamar_llm(conclusao: str, textos: list[str]) -> str:
    """Uma chamada ao Gemini; devolve o JSON cru. Separada para ser mockada nos testes.

    Cliente próprio, sem depender das funções internas da extração (Pessoa 1).
    """
    from google import genai
    from google.genai import types

    cliente = genai.Client(
        api_key=os.environ["GEMINI_API_KEY"], http_options=types.HttpOptions(timeout=TIMEOUT_MS)
    )
    resposta = cliente.models.generate_content(
        model=os.getenv("LLM_MODEL") or "gemini-3.5-flash-lite",
        contents=json.dumps({"conclusao": conclusao, "itens": textos}, ensure_ascii=False),
        config=types.GenerateContentConfig(
            system_instruction=PROMPT, response_mime_type="application/json", temperature=0
        ),
    )
    return resposta.text or ""


def _redigir(conclusao: str, textos: list[str]) -> tuple[str, list[str]]:
    """Aceita o texto do Gemini só se ele não trouxer nenhum número que não estava no original."""
    try:
        saida = json.loads(_chamar_llm(conclusao, textos))
        nova, novos = saida["conclusao"], saida["textos"]
        validos = (
            isinstance(nova, str) and nova.strip() and isinstance(novos, list) and len(novos) == len(textos)
            and all(isinstance(t, str) and t.strip() for t in novos)
            and _numeros(nova) <= _numeros(conclusao)
            and all(_numeros(n) <= _numeros(o) for n, o in zip(novos, textos))
        )
        if validos:
            return nova.strip(), [t.strip() for t in novos]
        log.warning("Dossiê: texto do Gemini recusado (formato ou número diferente); usando o texto fixo")
    except Exception as e:  # noqa: BLE001 - timeout, cota, JSON inválido: o dossiê sai com o texto fixo
        log.warning("Dossiê: Gemini falhou (%s); usando o texto fixo", type(e).__name__)
    return conclusao, textos


def montar_dossie(codigo: str, cliente_id: str) -> Dossie:
    """Fluxo do GET /redes/{codigo}/dossie."""
    rede = redes.montar_rede(codigo, cliente_id)
    f = fatos(rede, cliente_id)
    insights, conclusao = _insights(rede, f), _conclusao(rede, f)
    if insights:
        conclusao, textos = _redigir(conclusao, [i.texto for i in insights])
        insights = [i.model_copy(update={"texto": t}) for i, t in zip(insights, textos)]
    etapas = [e.strip() for e in re.split(r"(?<=[.!?])\s+", rede.roteiro) if e.strip()]
    return Dossie(rede_id=rede.codigo, conclusao=conclusao, insights=insights, modus_operandi=etapas, limites=LIMITES)
