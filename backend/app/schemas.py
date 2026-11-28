"""Contrato da ficha (Pessoa 1). Mudou algo aqui? Avise o time antes do merge."""

from datetime import date, datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel


class Canal(str, Enum):
    ligacao = "ligacao"
    whatsapp = "whatsapp"
    sms = "sms"
    email = "email"
    rede_social = "rede_social"
    outro = "outro"
    desconhecido = "desconhecido"


class Tipologia(str, Enum):
    falsa_central = "falsa_central"
    falso_parente = "falso_parente"
    falso_emprego = "falso_emprego"
    falsa_venda = "falsa_venda"
    falso_investimento = "falso_investimento"
    outro = "outro"


class TipoChave(str, Enum):
    cpf = "cpf"
    cnpj = "cnpj"
    email = "email"
    telefone = "telefone"
    aleatoria = "aleatoria"
    desconhecida = "desconhecida"


class Contato(BaseModel):
    telefone: str | None = None  # normalizado E.164 (+5583998120000)
    telefone_bruto: str | None = None  # como apareceu no relato
    canal: Canal = Canal.desconhecido
    tipologia: Tipologia = Tipologia.outro
    se_apresentou_como: str | None = None  # "central do banco", "seu filho"
    roteiro_resumo: str = ""  # 1–2 frases neutras descrevendo o script do golpe


class Dinheiro(BaseModel):
    chave_pix: str | None = None  # normalizada
    tipo_chave: TipoChave = TipoChave.desconhecida
    banco_destino: str | None = None
    nome_recebedor: str | None = None
    valor: float | None = None  # número (2000.0), nunca texto
    data_hora: datetime | None = None


class Confianca(BaseModel):
    """0.0 a 1.0 por campo; objeto fixo (o Gemini não aceita dict livre)."""

    telefone: float = 0
    canal: float = 0
    tipologia: float = 0
    chave_pix: float = 0
    valor: float = 0
    data_hora: float = 0


class RegistroCaso(BaseModel):
    contato: Contato
    dinheiro: Dinheiro
    confianca: Confianca


class LigacaoResumo(BaseModel):
    caso_id: str
    caso_id_curto: str  # 6 primeiros caracteres, exibido na tela
    motivo: str  # "telefone" | "chave_pix" | "roteiro"
    score: float  # 1.0 para ligação exata; similaridade para roteiro
    outro_cliente: bool
    tipologia: Tipologia
    criado_em: datetime
    indicador_mascarado: str | None  # "+55 83 9****-0000"; None para roteiro


class CasoDetalhe(BaseModel):
    caso_id: str
    caso_id_curto: str
    cliente_id: str  # "fintech_a" | "fintech_b"
    criado_em: datetime
    relato: str  # só do próprio cliente
    registro: RegistroCaso
    ligacoes: list[LigacaoResumo]


# --- Rede, dossiê e ações (handoff do protótipo v2). Espelho de frontend/src/types/contrato.ts ---


class Indicador(BaseModel):
    id: str
    tipo: Literal["telefone", "chave_pix"]
    label: str  # sempre mascarado
    conta_propria: bool  # chave que é conta de um cliente de quem consulta (conta laranja interna)


class CasoRede(BaseModel):
    id: str
    proprio: bool
    dia: date
    hora: int
    tipologia: Tipologia
    valor: float | None  # None se for de outro cliente
    idade_vitima: int | None  # None se for de outro cliente
    telefone_id: str | None  # None quando o relato não trouxe telefone
    chave_id: str | None  # None quando o relato não trouxe chave
    nivel: Literal[1, 2, 3, 4]  # 1 caso atual · 2 indicador direto · 3 cadeia · 4 só roteiro
    roteiro_similar_a: str | None = None  # id do caso, quando nivel = 4
    similaridade: float | None = None
    instituicao: str  # nome do próprio cliente ou "Outra instituição"


class Rede(BaseModel):
    id: str  # ex.: "LK-07"
    titulo: str
    caso_origem: str
    casos: list[CasoRede]
    indicadores: list[Indicador]
    roteiro_resumo: str


class Insight(BaseModel):
    texto: str
    confianca: Literal["alta", "media", "hipotese"]
    rotulo: str | None = None
    evidencias: list[str]  # ids de CasoRede


class Dossie(BaseModel):
    rede_id: str
    conclusao: str
    insights: list[Insight]
    modus_operandi: list[str]
    limites: list[str]


class PassoAcao(BaseModel):
    texto: str
    sistema: str


class Documento(BaseModel):
    titulo: str
    corpo: str


class Tela(BaseModel):
    tela: Literal["pix", "push"]


class Acao(BaseModel):
    id: str
    grupo: Literal["micro", "macro"]  # "Proteger agora" | "Desmontar a rede"
    titulo: str
    porque: str
    quem: str
    prazo: str
    base: str  # referência regulatória para o jurídico conferir
    disponibilidade: Literal["hoje", "roadmap"]
    passos: list[PassoAcao]
    documento: Documento | Tela
    efeito: Literal["contas", "med", "pix", "push", "chaves", "inst", "coaf", "policia", "tels"]


class Execucao(BaseModel):
    acao_id: str
    analista: str
    executada_em: datetime
    passos_marcados: list[bool]
