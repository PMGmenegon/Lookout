"""Contrato da ficha (Pessoa 1). Mudou algo aqui? Avise o time antes do merge."""

from datetime import datetime
from enum import Enum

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
