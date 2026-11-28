"""Normalização determinística (Pessoa 1). Sem IA: o LLM nunca é a última palavra."""

import re

import phonenumbers
from validate_docbr import CNPJ, CPF

from app.schemas import TipoChave

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_UUID = re.compile(r"^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$", re.IGNORECASE)


def normalizar_telefone(bruto: str | None) -> str | None:
    """Qualquer escrita de telefone BR -> E.164 (+5583998120000). Inválido -> None."""
    if not bruto:
        return None
    digitos = re.sub(r"\D", "", str(bruto))
    if not 8 <= len(digitos) <= 15:
        return None
    # "0 83 9..." (prefixo de longa distância) e "55..." sem o "+".
    if len(digitos) in (11, 12) and digitos.startswith("0"):
        digitos = digitos.lstrip("0")
    if str(bruto).strip().startswith(("+", "00")) and not digitos.startswith("55"):
        texto = "+" + digitos.removeprefix("00")  # internacional explícito (+1 ..., 00351 ...)
    elif digitos.startswith("55") and len(digitos) in (12, 13):
        texto = "+" + digitos
    else:
        texto = digitos
    try:
        num = phonenumbers.parse(texto, "BR")
    except phonenumbers.NumberParseException:
        return None
    if not phonenumbers.is_valid_number(num):
        return None
    return phonenumbers.format_number(num, phonenumbers.PhoneNumberFormat.E164)


def normalizar_chave(chave: str | None, tipo_sugerido: TipoChave | str | None = None) -> tuple[str | None, TipoChave]:
    """Chave Pix -> (valor normalizado, tipo). Decide o tipo pelo formato, não pelo LLM."""
    if not chave:
        return None, TipoChave.desconhecida
    bruto = str(chave).strip().strip(".,;:!?\"'()[]<>")
    if not bruto:
        return None, TipoChave.desconhecida
    if _EMAIL.match(bruto):
        return bruto.lower(), TipoChave.email
    if _UUID.match(bruto):
        return bruto.lower(), TipoChave.aleatoria

    digitos = re.sub(r"\D", "", bruto)
    sugerido = TipoChave(tipo_sugerido) if tipo_sugerido in TipoChave._value2member_map_ else None
    if digitos and re.fullmatch(r"[\d\s.()/+-]+", bruto):  # números com pontuação de máscara
        if len(digitos) == 14 and CNPJ().validate(digitos):
            return digitos, TipoChave.cnpj
        if len(digitos) == 11 and sugerido != TipoChave.telefone and CPF().validate(digitos):
            return digitos, TipoChave.cpf
        tel = normalizar_telefone(bruto)
        if tel:
            return tel, TipoChave.telefone
    # Chave parcial/estranha: guarda em minúsculas, sem inventar o tipo.
    return bruto.lower(), (sugerido if sugerido == TipoChave.aleatoria else TipoChave.desconhecida)


def mascarar_telefone(e164: str | None) -> str | None:
    """+5583998120000 -> +55 83 9****-0000 (só DDD, 1º dígito e final ficam visíveis)."""
    if not e164 or not e164.startswith("+55") or len(e164) < 12:
        return None
    ddd, assinante = e164[3:5], e164[5:]
    return f"+55 {ddd} {assinante[0]}****-{assinante[-4:]}"


_SENSIVEL = [
    re.compile(r"\S+@\S+"),  # e-mails / chaves
    re.compile(r"(?:R\$\s*)?\d[\d.,\s-]{3,}\d"),  # telefones, valores, documentos
]


def limpar_roteiro(texto: str | None) -> str:
    """Tira números/e-mails que o LLM tenha deixado no roteiro (melhora o embedding e a privacidade)."""
    if not texto:
        return ""
    for padrao in _SENSIVEL:
        texto = padrao.sub("", texto)
    return re.sub(r"\s{2,}", " ", texto).strip()


# ---------------- evidência: o indicador que o LLM devolveu está mesmo no relato? ----------------
_SEQ_NUMERICA = re.compile(r"\+?\d[\d\s().\-/]*\d")
_SO_MASCARA = re.compile(r"[\d\s().+/-]+")
# "Meu WhatsApp é (83) ...", "meu número: 83 ...": posse da VÍTIMA logo antes do número.
_POSSE_VITIMA = re.compile(
    r"\b(?:meu|minha)\s+(?:n[uú]mero|telefone|tel|celular|cel|whats\w*|zap|contato)"
    r"(?:\s+(?:pessoal|de\s+contato))?\s*(?:é|e|eh|:|=|-)?\s*(?:o\s+)?\(?\s*$",
    re.IGNORECASE,
)


def _norm(texto: str) -> str:
    return re.sub(r"\s+", " ", texto).strip().casefold()


def _variantes_digitos(valor: str) -> set[str]:
    d = re.sub(r"\D", "", valor)
    variantes = {d, d.lstrip("0")}
    if d.startswith("55") and len(d) in (12, 13):
        variantes.add(d[2:])  # LLM pôs o +55 que não estava escrito
    return {v for v in variantes if len(v) >= 6}


def _ocorrencias_numericas(valor: str, texto: str) -> list[int]:
    """Posições das sequências numéricas do texto (com máscara) que contêm os dígitos do valor."""
    variantes = _variantes_digitos(valor)
    return [
        m.start()
        for m in _SEQ_NUMERICA.finditer(texto)
        if any(v in re.sub(r"\D", "", m.group()) for v in variantes)
    ]


def aparece_no_texto(valor: str | None, texto: str | None) -> bool:
    """O valor está escrito no texto? Números comparam só dígitos (ignora máscara); o resto, sem caixa/espaços."""
    if not valor or not texto:
        return False
    if _SO_MASCARA.fullmatch(valor.strip()):
        return bool(_ocorrencias_numericas(valor, texto))
    v = _norm(valor)
    if v in _norm(texto):
        return True
    alnum = re.sub(r"[\W_]", "", v)
    return len(alnum) >= 8 and alnum in re.sub(r"[\W_]", "", _norm(texto))


def evidencia(valor: str | None, trecho: str | None, relato: str) -> float:
    """Teto de confiança pela evidência: 1.0 trecho literal do relato contendo o valor;
    0.5 o valor está no relato mas o trecho citado não confere; 0.0 sem evidência (descartar)."""
    if not valor:
        return 0.0
    if trecho and _norm(trecho) in _norm(relato) and aparece_no_texto(valor, trecho):
        return 1.0
    return 0.5 if aparece_no_texto(valor, relato) else 0.0


def e_telefone_da_vitima(valor: str | None, relato: str) -> bool:
    """True se o número aparece no relato precedido de posse da vítima ("meu número é ...")."""
    if not valor:
        return False
    posicoes = _ocorrencias_numericas(valor, relato)
    return bool(posicoes) and all(_POSSE_VITIMA.search(relato[max(0, p - 60) : p]) for p in posicoes)
