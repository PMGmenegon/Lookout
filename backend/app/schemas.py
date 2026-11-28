"""Contrato da ficha (Pessoa 1). Mudou algo aqui? Avise o time antes do merge."""

from datetime import datetime
from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field, field_validator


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


class TransacaoEntrada(BaseModel):
    cliente_id: str
    transacao_id: str
    nome_cliente: str | None = None
    idade_cliente: int | None = None
    valor: float
    chave_destino: str
    tipo_chave: TipoChave
    quando: datetime | None = None
    valor_medio: float | None = None
    destinatario_novo: bool = False
    pix_ultima_hora: int = 0


class Alerta(BaseModel):
    id: str
    criado_em: datetime
    status: Literal["novo", "confirmado", "descartado"]
    risco: Literal["alto", "medio"]
    score: float
    rede: str | None
    motivos: list[str]
    cliente_nome: str | None
    cliente_idade: int | None
    valor: float
    chave_mascarada: str
    quando: datetime
    caso_id: str | None
    analista: str | None
    decidido_em: datetime | None


class DecisaoEntrada(BaseModel):
    cliente_id: str
    analista: str = Field(min_length=1, max_length=80)
    decisao: Literal["confirmar", "descartar"]

    @field_validator("analista")
    @classmethod
    def validar_analista(cls, valor):
        valor = valor.strip()
        if not valor:
            raise ValueError("Informe o analista.")
        return valor


class LigacaoResumo(BaseModel):
    caso_id: str
    caso_id_curto: str  # 6 primeiros caracteres, exibido na tela
    motivo: str  # "telefone" | "chave_pix" | "roteiro"
    score: float  # 1.0 para ligação exata; similaridade para roteiro
    outro_cliente: bool
    tipologia: Tipologia
    criado_em: datetime
    indicador_mascarado: str | None  # "+55 83 9****-0000"; None para roteiro
    nome_vitima: str | None = None
    rede: str | None = None


class CasoDetalhe(BaseModel):
    caso_id: str
    caso_id_curto: str
    cliente_id: str  # "citibank" | "inst_b" | "inst_c" | "inst_d" | "inst_e"
    criado_em: datetime
    relato: str  # só do próprio cliente
    nome_vitima: str | None = None
    idade_vitima: int | None = None
    canal_entrada: str | None = None
    registro: RegistroCaso
    ligacoes: list[LigacaoResumo]
    rede: str | None = None


class ItemCaixa(BaseModel):
    caso_id: str
    caso_id_curto: str
    nome_vitima: str | None
    canal_entrada: str | None
    criado_em: datetime
    tipologia: Tipologia
    valor: float | None
    n_ligacoes: int
    rede: str | None


# --- Rede, dossiê e ações (handoff do protótipo v2). Espelho de frontend/src/types/contrato.ts ---


class Indicador(BaseModel):
    id: str
    tipo: Literal["telefone", "chave_pix"]
    rotulo: str
    conta_propria: bool  # chave que é conta de um cliente de quem consulta (conta laranja interna)
    contido: bool


class CasoRede(BaseModel):
    id: str
    proprio: bool
    dia: int
    criado_em: datetime
    tipologia: Tipologia
    valor: float | None  # None se for de outro cliente
    nome_vitima: str | None
    idade_vitima: int | None  # None se for de outro cliente
    telefone_id: str | None  # None quando o relato não trouxe telefone
    chave_id: str | None  # None quando o relato não trouxe chave
    nivel: Literal[1, 2, 3, 4]  # 1 caso atual · 2 indicador direto · 3 cadeia · 4 só roteiro


class LigacaoRoteiro(BaseModel):
    a: str
    b: str
    score: float


class Rede(BaseModel):
    codigo: str
    nome: str
    titulo: str
    status: Literal["crescendo", "ativa", "em contenção", "contida"]
    caso_raiz: str
    roteiro: str
    casos: list[CasoRede]
    indicadores: list[Indicador]
    roteiros: list[LigacaoRoteiro]


class RedeResumo(BaseModel):
    codigo: str
    nome: str
    titulo: str
    status: Literal["crescendo", "ativa", "em contenção", "contida"]
    n_casos: int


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


class Acao(BaseModel):
    id: Literal["bloqueio", "med", "pix", "push", "dict", "rc6", "coaf", "policia", "tels"]
    grupo: Literal["micro", "macro"]  # "Proteger agora" | "Desmontar a rede"
    titulo: str
    porque: str
    quem: str
    prazo: str
    base: str  # referência regulatória para o jurídico conferir
    disponibilidade: Literal["hoje", "roadmap"]
    passos: list[PassoAcao]
    documento_titulo: str | None
    documento: str | None
    tela: Literal["pix", "push"] | None
    efeito: Literal["contas", "med", "pix", "push", "chaves", "inst", "coaf", "policia", "tels"]
    executada_em: datetime | None


class Execucao(BaseModel):
    id: str
    rede: str
    acao_id: Literal["bloqueio", "med", "pix", "push", "dict", "rc6", "coaf", "policia", "tels"]
    analista: str
    executada_em: datetime


class Anexo(BaseModel):  # print enviado com o relato; só o próprio cliente recebe
    ordem: int
    mime: Literal["image/png", "image/jpeg", "image/webp"]
    dados: str  # base64
