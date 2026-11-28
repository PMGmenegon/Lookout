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
