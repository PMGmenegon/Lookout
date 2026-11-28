"""Normalização determinística (Pessoa 1). Sem IA: o LLM nunca é a última palavra."""

import re
import uuid
from typing import NamedTuple

import phonenumbers
from validate_docbr import CNPJ, CPF

from app.schemas import TipoChave

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_UUID = re.compile(
    r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}", re.IGNORECASE
)
# Token de telefone: só dígitos e máscara; "+" apenas no início. Letras ou "+" no meio -> não é telefone.
_TOKEN_TELEFONE = re.compile(r"\+?[\d\s().\-/]+")
_MASCARA_CPF = re.compile(r"\d{3}\.\d{3}\.\d{3}-\d{2}")
_MASCARA_CNPJ = re.compile(r"\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}")
# Máscara inequívoca de telefone: "+..." ou "(83) ..." ou final "9812-0000" / "9812 0000".
_MASCARA_TELEFONE = re.compile(r"\s*(?:\+|\().*|.*\d{4,5}[-\s]\d{4}\s*")
_CONTEXTO_CPF = re.compile(r"\bcpf\b", re.IGNORECASE)
_CONTEXTO_CNPJ = re.compile(r"\bcnpj\b", re.IGNORECASE)
_CONTEXTO_TELEFONE = re.compile(r"\b(?:telefone|tel|celular|cel|whats\w*|zap|fone)\b", re.IGNORECASE)


def normalizar_telefone(bruto: str | None) -> str | None:
    """Telefone escrito -> E.164 (+5583998120000). Inválido ou ambíguo -> None.

    - Valida o token antes de tirar a máscara (letras, "+" no meio -> None).
    - "+" ou "00" no início = número internacional explícito: é interpretado com o código que
      está escrito, nunca reinterpretado como brasileiro ("+1 83 99812-0000" -> None).
    - Sem prefixo internacional: Brasil ("0" de longa distância e "55" sem "+" aceitos).
    """
    if not bruto:
        return None
    token = str(bruto).strip()
    if not _TOKEN_TELEFONE.fullmatch(token):
        return None
    if _MASCARA_CPF.fullmatch(token) or _MASCARA_CNPJ.fullmatch(token):
        return None  # máscara de documento nunca é telefone
    digitos = re.sub(r"\D", "", token)
    if token.startswith("+") or digitos.startswith("00"):
        texto = "+" + (digitos[2:] if not token.startswith("+") else digitos)
    else:
        if len(digitos) in (11, 12) and digitos.startswith("0"):
            digitos = digitos[1:]  # "0 83 9..." (longa distância)
        texto = "+" + digitos if digitos.startswith("55") and len(digitos) in (12, 13) else digitos
    if not 8 <= len(re.sub(r"\D", "", texto)) <= 15:
        return None
    try:
        num = phonenumbers.parse(texto, "BR")
    except phonenumbers.NumberParseException:
        return None
    if not phonenumbers.is_valid_number(num):
        return None
    return phonenumbers.format_number(num, phonenumbers.PhoneNumberFormat.E164)


def canonizar_uuid(bruto: str) -> str | None:
    """UUID em qualquer grafia (maiúsculas, sem hífens) -> minúsculo com hífens. Não-UUID -> None."""
    if not _UUID.fullmatch(bruto):
        return None
    return str(uuid.UUID(hex=bruto.replace("-", "")))


class ChaveNormalizada(NamedTuple):
    bruto: str | None  # como veio (só sem espaços/pontuação nas bordas); para exibir
    valor: str | None  # forma canônica, vai para Dinheiro.chave_pix
    tipo: TipoChave
    vinculo: str | None  # "tipo:valor" para ligar casos; None quando o tipo não é certo


def _chave(bruto: str, valor: str | None, tipo: TipoChave) -> ChaveNormalizada:
    vinculo = f"{tipo.value}:{valor}" if valor and tipo != TipoChave.desconhecida else None
    return ChaveNormalizada(bruto, valor, tipo, vinculo)


def _chave_numerica(bruto: str, contexto: str | None) -> ChaveNormalizada:
    digitos = re.sub(r"\D", "", bruto)
    desconhecida = _chave(bruto, digitos, TipoChave.desconhecida)
    # Máscara inequívoca manda: CPF/CNPJ mascarado inválido nunca vira telefone.
    if _MASCARA_CPF.fullmatch(bruto):
        return _chave(bruto, digitos, TipoChave.cpf) if CPF().validate(digitos) else desconhecida
    if _MASCARA_CNPJ.fullmatch(bruto):
        return _chave(bruto, digitos, TipoChave.cnpj) if CNPJ().validate(digitos) else desconhecida
    tel = normalizar_telefone(bruto)
    if _MASCARA_TELEFONE.fullmatch(bruto):
        return _chave(bruto, tel, TipoChave.telefone) if tel else desconhecida

    # Só dígitos: decide pelo que é válido; empate só se resolve com contexto escrito no relato.
    candidatos = []
    if len(digitos) == 11 and CPF().validate(digitos):
        candidatos.append((TipoChave.cpf, digitos, _CONTEXTO_CPF))
    if len(digitos) == 14 and CNPJ().validate(digitos):
        candidatos.append((TipoChave.cnpj, digitos, _CONTEXTO_CNPJ))
    if tel:
        candidatos.append((TipoChave.telefone, tel, _CONTEXTO_TELEFONE))
    if len(candidatos) == 1:
        tipo, valor, _ = candidatos[0]
        return _chave(bruto, valor, tipo)
    com_contexto = [(t, v) for t, v, ctx in candidatos if contexto and ctx.search(contexto)]
    if len(com_contexto) == 1:
        return _chave(bruto, com_contexto[0][1], com_contexto[0][0])
    return desconhecida


def normalizar_chave(chave: str | None, contexto: str | None = None) -> ChaveNormalizada:
    """Chave Pix -> (bruto, valor canônico, tipo, vínculo). O tipo vem do formato, nunca do palpite do LLM.

    `contexto`: trecho do relato em volta da chave (ex.: "pix no cpf 529..."), usado só para
    desempatar uma sequência de dígitos que é ao mesmo tempo CPF e telefone válidos.
    """
    if not chave:
        return ChaveNormalizada(None, None, TipoChave.desconhecida, None)
    bruto = str(chave).strip().strip(".,;:!?\"'()[]<>")
    if not bruto:
        return ChaveNormalizada(None, None, TipoChave.desconhecida, None)
    if _EMAIL.match(bruto):
        return _chave(bruto, bruto.lower(), TipoChave.email)
    if (u := canonizar_uuid(bruto)) is not None:
        return _chave(bruto, u, TipoChave.aleatoria)
    if re.search(r"\d", bruto) and _TOKEN_TELEFONE.fullmatch(bruto):
        # Reavalia "(83)..." tirado da borda pelo strip acima.
        return _chave_numerica(str(chave).strip().strip(".,;:!?\"'[]<>"), contexto)
    # Chave parcial/estranha: guarda em minúsculas, sem inventar tipo e sem vínculo.
    return _chave(bruto, bruto.lower(), TipoChave.desconhecida)


def telefone_de_vinculo(e164: str | None) -> str | None:
    """Telefone do golpista já normalizado -> chave de vínculo ("telefone:+55...")."""
    return f"{TipoChave.telefone.value}:{e164}" if e164 and e164.startswith("+") else None


def chave_de_vinculo(chave_pix: str | None, tipo_chave: TipoChave | str | None) -> str | None:
    """Ficha já salva (Dinheiro.chave_pix + tipo_chave) -> chave de vínculo; tipo desconhecido -> None.

    Telefone como chave Pix e telefone de contato geram o MESMO vínculo, de propósito.
    """
    if not chave_pix or tipo_chave in (None, TipoChave.desconhecida, TipoChave.desconhecida.value):
        return None
    return f"{TipoChave(tipo_chave).value}:{chave_pix}"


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
_SEQ_NUMERICA = re.compile(r"\+?\(?\d[\d\s().\-/]*\d")
_SO_MASCARA = re.compile(r"[\d\s().+/-]+")
_PEDACO_TELEFONE = re.compile(r"\+?\(?\d{1,5}\)?(?:-\d{4})?")  # "+55", "(83)", "9", "9812", "99812-0000"
_MAX_GRUPOS = 6  # "+55 83 9 9812 0000" = 5 grupos separados por espaço
# "Meu WhatsApp é (83) ...", "meu CPF: 529...", "minha chave pix é ...": posse da VÍTIMA logo antes do identificador.
_POSSE_VITIMA = re.compile(
    r"\b(?:meu|minha)\s+(?:n[uú]mero|telefone|tel|celular|cel|whats\w*|zap|contato|cpf|cnpj|documento|"
    r"e-?mail|chave(?:\s+pix)?|pix)"
    # Qualificadores de uma lista fechada: "meu WhatsApp novo é", "minha chave pix antiga é".
    r"(?:\s+(?:nov[oa]|antig[oa]|atual|pessoal|principal|particular|reserva|fixo|comercial|verdadeir[oa]|"
    r"de\s+contato|do\s+trabalho|de\s+casa)){0,2}"
    r"\s*(?:é|e|eh|era|:|=|-)?\s*(?:o\s+)?\(?\s*$",
    re.IGNORECASE,
)
# Troca de falante só com discurso direto real: aspas, travessão de fala, "disse:".
# ("ele pediu meu CPF" é discurso indireto: o CPF continua sendo da vítima.)
_DISCURSO_DIRETO = re.compile(
    r"[\"“”«»]|(?:^|[\s:])'|(?:^|\s)[—–]|\b(?:disse|diz|falou|escreveu|respondeu|mandou|afirmou|perguntou)\s*:",
    re.IGNORECASE,
)
# Quem fala é decidido pelo ÚLTIMO verbo de fala antes da citação: 1ª pessoa (com ou sem "eu",
# "falei: '...'") é a vítima; "disse"/"diz" só é 1ª pessoa com "eu" explícito.
_VERBO_FALA = re.compile(
    r"\b(?:(eu)\s+)?(falei|escrevi|respondi|mandei|passei|informei|perguntei|expliquei|digitei|"
    r"disse|diz|falou|escreveu|respondeu|mandou|afirmou|perguntou|passou|informou)\b",
    re.IGNORECASE,
)
_PRIMEIRA_PESSOA = {"falei", "escrevi", "respondi", "mandei", "passei", "informei", "perguntei", "expliquei", "digitei"}
# "O (83) 99111-2222 é o meu número": posse da vítima DEPOIS do token.
_POSSE_DEPOIS = re.compile(r"\s*[,)]?\s*(?:é|e|eh|era|:)\s+(?:o\s+|a\s+)?(?:meu|minha)\b", re.IGNORECASE)
# Evidência positiva de que o identificador é do recebedor/golpista.
_PISTA_ANTES = re.compile(
    r"\b(?:pix|chave|key|transferi|transfer[êe]ncia|depositei|dep[óo]sito|paguei|mandei|enviei|from)\b"
    r"|\bconta\s+(?:de|do|da)\b"
    r"|\b(?:ligou|ligaram|ligando|chamou|chamaram|mensagem|msg|sms|recebi)\b"
    r"|\b(?:no|pelo|via)\s+(?:whats\w*|zap|telegram)\b"
    r"|\b(?:n[uú]mero|celular|telefone|whats\w*|cpf|cnpj|e-?mail|chave)\s+(?:dele|dela|do\s+golpista|da\s+golpista)\b"
    # Rótulo explícito de destino logo antes do token: "Destinatário: x@y", "Favorecido: 529...".
    r"|\b(?:destinat[áa]ri[oa]|recebedor[a]?|favorecid[oa])\s*:\s*$"
    # Origem explícita do contato logo antes do token: "A chamada veio de (83) ...".
    r"|\b(?:chamada|liga[çc][ãa]o|mensagem)\s+veio\s+(?:de|do|da)\s+(?:um\s+)?(?:n[uú]mero\s+)?$",
    re.IGNORECASE,
)
_PISTA_DEPOIS = re.compile(
    r"\s*[,)]?\s*(?:(?:é|era)\s+(?:o|a)\s+)?(?:\w+\s+){0,2}(?:dele|dela|do\s+golpista|da\s+golpista|do\s+recebedor)\b",
    re.IGNORECASE,
)
_FIM_DE_FRASE = re.compile(r"[.!?;\n](?=\s|$)")


def _norm(texto: str) -> str:
    return re.sub(r"\s+", " ", texto).strip().casefold()


def _canon_digitos(digitos: str) -> str:
    """Forma comparável: sem zeros à esquerda (0 de longa distância) e sem o 55 do Brasil."""
    d = digitos.lstrip("0")
    return d[2:] if d.startswith("55") and len(d) in (12, 13) else d


_PREFIXO_INTERNACIONAL = re.compile(r"\+\(?\d{1,3}\)?|00|00\d{1,3}")  # "+1", "+55", "00", "001", "00351"


def _interior_internacional(grupos: list[str]) -> set[int]:
    """Índices dos grupos que ficam DENTRO de um número internacional (depois do prefixo
    "+cc", "00 cc" ou "00cc", até o último pedaço de telefone contíguo)."""
    interior: set[int] = set()
    for k, g in enumerate(grupos):
        if k in interior or not _PREFIXO_INTERNACIONAL.fullmatch(g) or k + 1 >= len(grupos):
            continue
        j = k + 1
        while j < len(grupos) and _PEDACO_TELEFONE.fullmatch(grupos[j]):
            interior.add(j)
            j += 1
    return interior


def _numeros_escritos(texto: str):
    """Cada número escrito no texto, separadamente: (posição, dígitos, trecho original).

    Uma sequência como "20/11 83 9 9812 0000" gera janelas de grupos contíguos
    ("20/11", "83 9 9812 0000", ...), nunca uma cadeia única com todos os dígitos.
    """
    for seq in _SEQ_NUMERICA.finditer(texto):
        grupos = list(re.finditer(r"\S+", seq.group()))
        interior = _interior_internacional([g.group() for g in grupos])
        for i in range(len(grupos)):
            # "+1 83 99812-0000", "00 1 83 ...", "001 83 ...": o prefixo internacional pertence ao
            # número inteiro; nenhuma janela recomeça no interior dele.
            if i in interior:
                continue
            for j in range(i, min(i + _MAX_GRUPOS, len(grupos))):
                # CPF, CNPJ, data ("20/11"), valor ("1.500") são atômicos: nunca se emendam ao vizinho.
                if j > i and any(not _PEDACO_TELEFONE.fullmatch(g.group()) for g in grupos[i : j + 1]):
                    break
                trecho = seq.group()[grupos[i].start() : grupos[j].end()]
                yield seq.start() + grupos[i].start(), re.sub(r"\D", "", trecho), trecho


class Ocorrencia(NamedTuple):
    """Um token inteiro do relato que confere com o valor devolvido pelo modelo."""

    texto: str  # como está escrito no relato (com máscara/prefixo)
    inicio: int
    fim: int


_BORDA_EMAIL_ANTES = r"(?<![\w.+%-])"
_TOKEN_EMAIL = re.compile(_BORDA_EMAIL_ANTES + r"[\w.+%-]+@[\w-]+(?:\.[\w-]+)+(?![\w@-])")
# Borda do UUID: \w (inclui "_" e letras Unicode), "-" e "." seguido de continuação ("x.pdf",
# "ref.<uuid>") fazem parte do token; vírgula e ponto final de frase continuam sendo borda.
_TOKEN_UUID = re.compile(
    r"(?<![\w-])(?<!\w\.)"
    r"(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})"
    r"(?![\w-])(?!\.\w)",
    re.IGNORECASE,
)
_BORDAS = ".,;:!?\"'()[]<>{}"


def _ocorrencias_numericas(valor: str, texto: str) -> list[Ocorrencia]:
    """Números escritos no texto IGUAIS ao valor (ignorando máscara, 0 e +55)."""
    alvo = _canon_digitos(re.sub(r"\D", "", valor))
    if len(alvo) < 6:
        return []
    achados = {}
    for pos, digitos, trecho in _numeros_escritos(texto):
        if _canon_digitos(digitos) == alvo:
            achados.setdefault(pos, Ocorrencia(trecho, pos, pos + len(trecho)))
    return [achados[k] for k in sorted(achados)]


def ocorrencias(valor: str | None, texto: str | None) -> list[Ocorrencia]:
    """Tokens INTEIROS do texto que conferem com o valor. Nunca substring de outro token:
    "ana@example.com" não confere com "joana@example.com", nem um pedaço de UUID com o UUID."""
    if not valor or not texto:
        return []
    v = valor.strip().strip(_BORDAS)
    if not v:
        return []
    if "@" in v:
        alvo = v.casefold()
        return [Ocorrencia(m.group(), m.start(), m.end()) for m in _TOKEN_EMAIL.finditer(texto) if m.group().casefold() == alvo]
    if (u := canonizar_uuid(v)) is not None:
        return [Ocorrencia(m.group(), m.start(), m.end()) for m in _TOKEN_UUID.finditer(texto) if canonizar_uuid(m.group()) == u]
    if _SO_MASCARA.fullmatch(v):
        return _ocorrencias_numericas(v, texto)
    # Texto livre: palavras inteiras, sem colar em e-mail/UUID/número vizinho (sem "-", "@", ".x" nas bordas).
    padrao = r"(?<![\w@.\-])" + r"\s+".join(map(re.escape, v.split())) + r"(?![\w@\-]|\.\w)"
    return [Ocorrencia(m.group(), m.start(), m.end()) for m in re.finditer(padrao, texto, re.IGNORECASE)]


def aparece_no_texto(valor: str | None, texto: str | None) -> bool:
    return bool(ocorrencias(valor, texto))


def _spans_do_trecho(trecho: str | None, relato: str) -> list[tuple[int, int]]:
    if not trecho or not trecho.split():
        return []
    padrao = r"\s+".join(map(re.escape, trecho.split()))
    return [m.span() for m in re.finditer(padrao, relato, re.IGNORECASE)]


class Evidencia(NamedTuple):
    teto: float  # 1.0 dentro de trecho literal; 0.5 só no relato; 0.0 sem evidência (descartar)
    ocorrencias: list[Ocorrencia]  # tokens do relato que conferem: são ELES que se normalizam


def conferir(valor: str | None, trecho: str | None, relato: str) -> Evidencia:
    """Procura o valor do modelo no relato e devolve os tokens originais (com máscara/prefixo)."""
    achados = ocorrencias(valor, relato)
    if not achados:
        return Evidencia(0.0, [])
    spans = _spans_do_trecho(trecho, relato)
    dentro = any(a <= o.inicio and o.fim <= b for o in achados for a, b in spans)
    return Evidencia(1.0 if dentro else 0.5, achados)


def evidencia(valor: str | None, trecho: str | None, relato: str) -> float:
    """Só o teto de confiança de conferir()."""
    return conferir(valor, trecho, relato).teto


def telefone_dos_tokens(achados: list[Ocorrencia]) -> tuple[str | None, str | None, bool]:
    """Normaliza os tokens do relato (não a grafia do modelo) -> (E.164, bruto, conflito).
    Ocorrências válidas que normalizam para números diferentes = conflito -> sem telefone."""
    if not achados:
        return None, None, False
    normalizados = [(o, normalizar_telefone(o.texto)) for o in achados]
    validos = {t for _, t in normalizados if t}
    if len(validos) == 1:
        e164 = validos.pop()
        # bruto = a ocorrência que gerou o E.164, não a primeira do relato.
        return e164, next(o.texto for o, t in normalizados if t == e164), False
    return None, achados[0].texto, len(validos) > 1


def _contexto(relato: str, o: Ocorrencia) -> str:
    """A frase do relato até o token (no máximo 60 caracteres antes), para desempatar CPF x celular."""
    antes = re.split(r"[.!?\n]", relato[max(0, o.inicio - 60) : o.inicio])[-1]
    return antes + o.texto


def chave_dos_tokens(achados: list[Ocorrencia], relato: str) -> tuple[ChaveNormalizada, bool]:
    """Normaliza os tokens do relato -> (chave, conflito). Máscara de documento e prefixo internacional
    escritos no relato valem; tipos/valores válidos diferentes entre ocorrências = conflito -> sem vínculo."""
    if not achados:
        return ChaveNormalizada(None, None, TipoChave.desconhecida, None), False
    resultados = [normalizar_chave(o.texto, _contexto(relato, o)) for o in achados]
    validos = [r for r in resultados if r.tipo != TipoChave.desconhecida]
    if len({(r.tipo, r.valor) for r in validos}) == 1:
        return validos[0], False
    r = resultados[0]
    return ChaveNormalizada(r.bruto, r.valor, TipoChave.desconhecida, None), len(validos) > 1


def _fala_do_golpista(fala: str) -> bool:
    """A posse está dentro de discurso direto de OUTRA pessoa? Exige marca de discurso direto e que o
    último verbo de fala antes dela não seja da vítima ("falei:", "respondi:", "eu disse:")."""
    if not _DISCURSO_DIRETO.search(fala):
        return False
    verbos = list(_VERBO_FALA.finditer(fala))
    if not verbos:
        return True  # 'Ele: “meu celular é ...”'
    ultimo = verbos[-1]
    return not (ultimo.group(1) or ultimo.group(2).lower() in _PRIMEIRA_PESSOA)


def _papel_da_ocorrencia(o: Ocorrencia, relato: str) -> str:
    """'vitima', 'outro' (evidência positiva de recebedor/golpista) ou 'incerto' para UMA ocorrência."""
    antes = relato[max(0, o.inicio - 80) : o.inicio]
    depois = relato[o.fim : o.fim + 40]
    frase = _FIM_DE_FRASE.split(antes)[-1]  # só a frase do token
    posse = _POSSE_VITIMA.search(antes)
    if posse:
        # Dentro de discurso direto do golpista ("Ele disse: 'Meu CPF é ...'"), a posse é dele.
        return "outro" if _fala_do_golpista(_FIM_DE_FRASE.split(antes[: posse.start()])[-1]) else "vitima"
    if _POSSE_DEPOIS.match(depois):
        return "outro" if _fala_do_golpista(frase) else "vitima"
    if _pista_positiva(frase) or _PISTA_DEPOIS.match(depois):
        return "outro"
    return "incerto"


# Negação que anula a pista na MESMA oração: "Não fiz Pix para ...", "nunca mandei pro pix ...".
_NEGACAO = re.compile(r"\b(?:n[ãa]o|nunca|nem|jamais)\b", re.IGNORECASE)
# Fronteira de oração: vírgula, ponto e vírgula, dois-pontos, ou conectivo que abre outra oração.
_FRONTEIRA_ORACAO = re.compile(r"[,;:]|\b(?:e|mas|por[ée]m|depois|ent[ãa]o|a[íi]|s[óo] que)\b", re.IGNORECASE)


def _pista_positiva(frase: str) -> bool:
    """Alguma pista de destino/golpista NÃO negada na própria oração. "Não reconheci a compra e fiz Pix
    para ..." vale (a negação é de outra oração); "Não fiz Pix para ..." não vale."""
    for m in _PISTA_ANTES.finditer(frase):
        antes = frase[: m.start()]
        fronteiras = list(_FRONTEIRA_ORACAO.finditer(antes))
        oracao = antes[fronteiras[-1].end():] if fronteiras else antes
        if not _NEGACAO.search(oracao):
            return True
    return False


def papel_do_identificador(valor: str | None, relato: str) -> str | None:
    """Papel do identificador segundo o relato, olhando cada ocorrência (token inteiro):
    "vitima"  -> toda ocorrência é posse da vítima ("meu telefone é ...", "... é o meu número");
    "outro"   -> há evidência positiva perto de alguma ocorrência de que é do recebedor/golpista
                 ("Pix para", "chave", "conta de", "ele ligou do", "número dele") e nenhuma é da vítima;
    "incerto" -> mistura de vítima com outro, ou nenhuma evidência positiva;
    None      -> o identificador não está no relato.
    Só "outro" pode gerar vínculo."""
    achados = ocorrencias(valor, relato)
    if not achados:
        return None
    papeis = [_papel_da_ocorrencia(o, relato) for o in achados]
    if "vitima" in papeis:
        return "vitima" if all(p == "vitima" for p in papeis) else "incerto"
    return "outro" if "outro" in papeis else "incerto"


def e_telefone_da_vitima(valor: str | None, relato: str) -> bool:
    """True se TODA ocorrência do número no relato vem logo após posse da vítima, fora de fala citada."""
    return papel_do_identificador(valor, relato) == "vitima"


# ---------------- data/hora: o relato traz hora explícita? ----------------
# Horas por extenso ("nove", "três", "vinte e duas"...).
_HORA_EXTENSO = (
    r"(?:uma|um|duas|dois|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|treze|qu?atorze|catorze|"
    r"quinze|dezesseis|dezessete|dezoito|dezenove|vinte(?:\s+e\s+(?:uma|um|duas|dois|tr[êe]s))?)"
)
_HORA_EXPLICITA = re.compile(
    # Por extenso só com marca de hora (evita "fiz as duas transferências"):
    r"\b(?:às|pelas|umas|lá\s+pelas|por\s+volta\s+das)\s+" + _HORA_EXTENSO + r"\b"  # às nove
    + r"|\b" + _HORA_EXTENSO + r"\s+e\s+(?:meia|quinze|vinte|trinta|quarenta|dez|cinco)\b"  # nove e meia
    + r"|\b" + _HORA_EXTENSO + r"\s+horas?\b"  # nove horas
    + r"|\b" + _HORA_EXTENSO + r"\s+d[ae]\s+(?:manhã|manha|tarde|noite|madrugada)\b"  # três da tarde
    + r"|\b\d{1,2}\s*(?:h|hs|hrs?|horas?)\b"  # 15h, 9 horas
    r"|\b\d{1,2}h\d{2}\b"  # 14h30
    r"|\b\d{1,2}:\d{2}\b"  # 14:12
    r"|\b(?:às|as|pelas|umas|lá\s+pelas)\s+\d{1,2}\b"  # às 9
    r"|\b\d{1,2}\s+e\s+meia\b"  # 9 e meia
    r"|\bmei[oa][- ](?:dia|noite)\b"
    r"|\b\d{1,2}\s*(?:am|pm)\b",
    re.IGNORECASE,
)
_PERIODO_DO_DIA = re.compile(
    r"\b(?:manhã|manha|tarde|noite|madrugada|cedo|cedinho|morning|afternoon|evening|night)\b", re.IGNORECASE
)


def precisao_da_hora(relato: str) -> str:
    """'hora' (hora explícita no relato), 'periodo' (só "de manhã", "à noite"...) ou 'nenhuma'."""
    if _HORA_EXPLICITA.search(relato):
        return "hora"
    return "periodo" if _PERIODO_DO_DIA.search(relato) else "nenhuma"
