"""Texto do embedding do roteiro (Pessoa 1). Contrato usado por app/casos.py (_texto_do_roteiro):

    from app.ia.fingerprint import fingerprint
    texto = fingerprint(registro)   # str; "" se nada conhecido

O texto sai SÓ de valores controlados: canal e tipologia (enums da ficha) e categorias fixas para
quem o golpista finge ser e a ação pedida. Nunca leva texto livre (roteiro_resumo, se_apresentou_como),
nome, valor, telefone, chave, CPF, CNPJ, e-mail ou UUID: só o RÓTULO de uma categoria desta lista sai.
Campo desconhecido é omitido; a mesma ficha gera sempre o mesmo texto.
"""

import re

from app.schemas import Canal, RegistroCaso, Tipologia

_CANAL = {
    Canal.ligacao: "ligação telefônica",
    Canal.whatsapp: "mensagem de whatsapp",
    Canal.sms: "sms",
    Canal.email: "e-mail",
    Canal.rede_social: "rede social",
}
_TIPOLOGIA = {
    Tipologia.falsa_central: "falsa central de banco",
    Tipologia.falso_parente: "falso parente com número novo",
    Tipologia.falso_emprego: "falsa oferta de emprego",
    Tipologia.falsa_venda: "falsa venda de produto",
    Tipologia.falso_investimento: "falso investimento",
}
# (rótulo, padrão) — só o rótulo sai; o padrão é procurado no texto livre da ficha.
_FINGE_SER = [
    ("funcionário de banco", r"banco|central|seguran[çc]a|fraude|ger[êe]n|atendente|cart[ãa]o|antifraude"),
    ("parente", r"filh[oa]|m[ãa]e|\bpai\b|parente|sobrinh[oa]|net[oa]|irm[ãa]o?|prim[oa]|\bti[oa]\b|marido|esposa|familiar"),
    ("recrutador", r"recrutador|\brh\b|vaga|emprego|contratante|tarefa"),
    ("vendedor", r"vendedor|loja|anunciante|an[úu]ncio"),
    ("consultor de investimentos", r"investiment|corretora|consultor|trader|cripto"),
    ("operadora ou suporte técnico", r"operadora|suporte|t[ée]cnic"),
    ("órgão público", r"governo|receita|inss|pol[íi]cia|detran|justi[çc]a|tribunal|prefeitura"),
    ("empresa de crédito", r"empr[ée]stimo|cr[ée]dito|financeira"),
]
_ACAO = [
    ("transferir para conta segura", r"conta (?:segura|de prote[çc][ãa]o|tempor[áa]ria)|proteger (?:o )?dinheiro|passe todo o dinheiro"),
    ("fazer pix", r"\bpix\b|transfer|depositar|dep[óo]sito"),
    ("pagar boleto ou conta", r"boleto|conta (?:de luz|de [áa]gua|atrasada|urgente|em atraso)|d[íi]vida|d[ée]bito"),
    ("pagar taxa para liberar", r"\btaxa\b|tarifa|frete|liberar (?:o )?(?:saque|pr[êe]mio|cr[ée]dito|empr[ée]stimo)"),
    ("informar senha ou código", r"senha|c[óo]digo|token"),
    ("clicar em link", r"\blink\b"),
    ("pagamento antecipado de compra", r"pagamento antecipado|nunca (?:recebi|chegou)|n[ãa]o (?:recebi|entregou)"),
]


def _categorias(texto: str, tabela) -> list[str]:
    return sorted({rotulo for rotulo, padrao in tabela if re.search(padrao, texto, re.IGNORECASE)})


def fingerprint(registro: RegistroCaso) -> str:
    """Ficha -> texto da abordagem do golpe, só com rótulos controlados."""
    c = registro.contato
    livre = f"{c.se_apresentou_como or ''} {c.roteiro_resumo or ''}"
    partes = []
    if c.canal in _CANAL:
        partes.append(f"canal: {_CANAL[c.canal]}")
    if c.tipologia in _TIPOLOGIA:
        partes.append(f"golpe: {_TIPOLOGIA[c.tipologia]}")
    if finge := _categorias(c.se_apresentou_como or "", _FINGE_SER):
        partes.append("finge ser: " + ", ".join(finge))
    if acoes := _categorias(livre, _ACAO):
        partes.append("pede: " + ", ".join(acoes))
    return " | ".join(partes)
