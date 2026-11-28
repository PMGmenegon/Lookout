"""Fingerprint da abordagem do golpe (Pessoa 1).

Texto curto e estável que descreve COMO o golpe foi aplicado (canal, quem o golpista finge ser,
pretexto, ação pedida, roteiro limpo), para virar embedding e ligar casos parecidos. Nunca leva
nome, valor, telefone, chave Pix, CPF, CNPJ, e-mail ou UUID: esses dados ficam nos vínculos
determinísticos (normalizacao.chave_de_vinculo / telefone_de_vinculo).
"""

import re

from app.schemas import Canal, RegistroCaso, Tipologia

# Quem o golpista finge ser: categoria fixa (nunca o texto livre, que pode trazer nome).
_PAPEIS = [
    ("funcionário de banco", r"banco|central|seguran[çc]a|ger[êe]ncia|gerente|atendente|cart[ãa]o"),
    ("parente", r"filh[oa]|m[ãa]e|pai|parente|sobrinh[oa]|net[oa]|irm[ãa]o?|prim[oa]|tia|tio|marido|esposa|familiar"),
    ("recrutador", r"recrutador|rh|empresa|vaga|emprego|contratante"),
    ("vendedor", r"vendedor|loja|anunciante|vendedora"),
    ("consultor de investimentos", r"investimento|corretora|consultor|trader|cripto"),
    ("suporte técnico", r"suporte|t[ée]cnico|operadora|provedor"),
    ("órgão público", r"governo|receita|inss|pol[íi]cia|detran|justi[çc]a|tribunal|prefeitura"),
]
_PRETEXTOS = [
    ("transação suspeita", r"suspeit|clonad|fraude|invadid|bloquead|compra n[ãa]o reconhecida"),
    ("número novo", r"n[úu]mero novo|trocou de (?:n[úu]mero|celular)|celular novo|whats(?:app)? novo"),
    ("pagamento de conta", r"boleto|conta (?:de luz|de [áa]gua|atrasada|urgente)|d[íi]vida|conta em atraso"),
    ("oferta de trabalho", r"emprego|vaga|tarefa|avaliar produtos|renda extra"),
    ("promessa de lucro", r"investiment|lucro|rendimento|cripto|retorno"),
    ("venda de produto", r"an[úu]ncio|produto|venda|vend[ae]|entrega"),
    ("prêmio", r"pr[êe]mio|sorteio|ganhou"),
]
_ACOES = [
    ("transferir para conta segura", r"conta segura|proteger (?:o )?dinheiro"),
    ("fazer pix", r"\bpix\b|transfer[êe]ncia|transferir|depositar|dep[óo]sito"),
    ("pagar taxa", r"\btaxa\b|tarifa|liberar (?:o )?saque"),
    ("informar senha ou código", r"senha|c[óo]digo|token"),
    ("clicar em link", r"\blink\b"),
    ("pagamento antecipado", r"pagamento antecipado|pagar antes"),
]

# Dados pessoais que podem ter escapado para o texto livre do roteiro.
_PII = [
    re.compile(r"\S+@\S+"),  # e-mail / chave e-mail
    re.compile(r"\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b", re.IGNORECASE),  # UUID
    re.compile(r"(?:R\$\s*)?\+?\(?\d[\d\s().,/-]*\d?"),  # telefone, CPF, CNPJ, valor, data, qualquer número
    re.compile(
        r"\b(?:um|uma|dois|duas|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|cem|cento|duzentos|trezentos|"
        r"quinhentos|mil|milh[õo]es|milh[ãa]o|reais|real)\b",
        re.IGNORECASE,
    ),  # valores por extenso
]


def _categorias(texto: str, tabela) -> list[str]:
    return sorted({nome for nome, padrao in tabela if re.search(padrao, texto, re.IGNORECASE)})


# Palavras que podem abrir frase com maiúscula sem ser nome próprio.
_INICIOS_COMUNS = frozenset(
    ["o", "a", "os", "as", "um", "uma", "golpista", "golpistas", "criminoso", "criminosos", "fraudador", "fraudadores", "vítima", "ele", "ela", "eles", "elas", "após", "depois", "durante", "em", "no", "na", "nos", "nas", "com", "se", "quando", "pessoa", "suposto", "suposta", "falso", "falsa", "alguém", "diz", "dizendo", "afirma", "finge", "liga", "ligou", "manda", "mandou", "envia", "enviou", "pede", "pediu", "oferece", "promete", "anuncia", "avisa"]
)


def _roteiro_limpo(texto: str, nomes: set[str]) -> str:
    """Sem PII e sem nomes próprios; minúsculo e estável. Palavra com maiúscula só fica se for um início
    comum de frase ("O", "Golpista"); palavras de `nomes` (ex.: nome_recebedor) saem em qualquer caixa."""
    for padrao in _PII:
        texto = padrao.sub(" ", texto)
    palavras = []
    for palavra in re.findall(r"[^\W\d_]+", texto):
        minuscula = palavra.lower()
        if minuscula in nomes or (palavra[0].isupper() and minuscula not in _INICIOS_COMUNS):
            continue  # provável nome próprio (pessoa, banco, loja): fica de fora
        palavras.append(minuscula)
    return " ".join(palavras)


def fingerprint(registro: RegistroCaso) -> str:
    """Ficha -> texto da abordagem. Mesma ficha, mesmo texto; campo desconhecido é omitido."""
    c = registro.contato
    base = f"{c.se_apresentou_como or ''} {c.roteiro_resumo or ''}"
    partes = []
    if c.canal not in (Canal.desconhecido, Canal.outro):
        partes.append(f"canal: {c.canal.value}")
    if c.tipologia != Tipologia.outro:
        partes.append(f"tipologia: {c.tipologia.value}")
    if papeis := _categorias(c.se_apresentou_como or "", _PAPEIS):
        partes.append("finge ser: " + ", ".join(papeis))
    if pretextos := _categorias(base, _PRETEXTOS):
        partes.append("pretexto: " + ", ".join(pretextos))
    if acoes := _categorias(base, _ACOES):
        partes.append("pede: " + ", ".join(acoes))
    nomes = {n.lower() for n in re.findall(r"[^\W\d_]+", registro.dinheiro.nome_recebedor or "")}
    if roteiro := _roteiro_limpo(c.roteiro_resumo or "", nomes):
        partes.append("roteiro: " + roteiro)
    return " | ".join(partes)
