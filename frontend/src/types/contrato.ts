/* Espelho de backend/app/schemas.py (ESPECIFICACAO_LOOKOUT.md §5). Datas são strings ISO.
   Mudou algo aqui? Mude junto schemas.py e docs/api.md e avise o time (regra 8). */

export type ClienteId = 'citibank' | 'inst_b' | 'inst_c' | 'inst_d' | 'inst_e'
export type Canal = 'ligacao' | 'whatsapp' | 'sms' | 'email' | 'rede_social' | 'outro' | 'desconhecido'
export type Tipologia = 'falsa_central' | 'falso_parente' | 'falso_emprego' | 'falsa_venda' | 'falso_investimento' | 'outro'
export type TipoChave = 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria' | 'conta' | 'desconhecida'

export interface Contato {
  telefone: string | null // E.164
  telefone_bruto: string | null
  canal: Canal
  tipologia: Tipologia
  se_apresentou_como: string | null
  roteiro_resumo: string
}

export interface Dinheiro {
  chave_pix: string | null // conta do cliente = "conta:0001-0074"
  tipo_chave: TipoChave
  banco_destino: string | null
  nome_recebedor: string | null
  valor: number | null
  data_hora: string | null
}

export interface Confianca {
  telefone: number
  canal: number
  tipologia: number
  chave_pix: number
  valor: number
  data_hora: number
}

export interface RegistroCaso {
  contato: Contato
  dinheiro: Dinheiro
  confianca: Confianca
}

export interface CasoEntrada {
  cliente_id: ClienteId
  relato: string
  nome_vitima?: string | null
  idade_vitima?: number | null
  canal_entrada?: string | null
  prints?: PrintEntrada[] // opcional: até 2 imagens (PNG, JPEG ou WebP, até 4 MB cada)
}

export type MimePrint = 'image/png' | 'image/jpeg' | 'image/webp'

export interface PrintEntrada {
  mime: MimePrint
  dados: string // base64, sem o prefixo "data:"
}

export interface Anexo { // GET /casos/{id}/anexos: só do próprio cliente
  ordem: number
  mime: MimePrint
  dados: string // base64
}

export type Motivo = 'telefone' | 'chave_pix' | 'roteiro'

export interface LigacaoResumo {
  caso_id: string
  caso_id_curto: string
  motivo: Motivo
  score: number
  outro_cliente: boolean
  tipologia: Tipologia
  criado_em: string
  indicador_mascarado: string | null
  nome_vitima: string | null // só se o caso for do mesmo cliente
  rede: string | null
}

export interface CasoDetalhe {
  caso_id: string
  caso_id_curto: string
  cliente_id: ClienteId
  criado_em: string
  relato: string
  nome_vitima: string | null
  idade_vitima: number | null
  canal_entrada: string | null
  registro: RegistroCaso
  ligacoes: LigacaoResumo[]
  rede: string | null
}

export interface ItemCaixa {
  caso_id: string
  caso_id_curto: string
  nome_vitima: string | null
  canal_entrada: string | null
  criado_em: string
  tipologia: Tipologia
  valor: number | null
  n_ligacoes: number
  rede: string | null
}

export interface GrafoNo {
  id: string
  type: 'caso' | 'telefone' | 'chave_pix'
  proprio?: boolean
  label: string
}
export interface GrafoAresta {
  source: string
  target: string
  label: 'telefone' | 'chave' | 'roteiro'
}
export interface GrafoCaso {
  nodes: GrafoNo[]
  edges: GrafoAresta[]
}

export type Nivel = 1 | 2 | 3 | 4

export interface CasoRede {
  id: string
  proprio: boolean
  dia: number // 0 = 18 dias atrás, 18 = hoje
  criado_em: string
  tipologia: Tipologia
  nivel: Nivel
  telefone_id: string | null
  chave_id: string | null
  valor: number | null // null se de outra instituição
  nome_vitima: string | null
  idade_vitima: number | null
}

export interface Indicador {
  id: string // "t:+5583998120050" | "k:<chave>"
  tipo: 'telefone' | 'chave_pix'
  rotulo: string // sempre mascarado
  conta_propria: boolean
  contido: boolean
}

export interface LigacaoRoteiro {
  a: string
  b: string
  score: number
}

export type StatusRede = 'crescendo' | 'ativa' | 'em contenção' | 'contida'

export interface Rede {
  codigo: string
  nome: string
  titulo: string
  status: StatusRede
  caso_raiz: string
  roteiro: string
  casos: CasoRede[]
  indicadores: Indicador[]
  roteiros: LigacaoRoteiro[]
}

export interface RedeResumo {
  codigo: string
  nome: string
  titulo: string
  status: StatusRede
  n_casos: number
}

export interface Passo {
  texto: string
  sistema: string
}

export type AcaoId = 'bloqueio' | 'med' | 'pix' | 'push' | 'dict' | 'rc6' | 'coaf' | 'policia' | 'tels'
export type Efeito = 'contas' | 'med' | 'pix' | 'push' | 'chaves' | 'inst' | 'coaf' | 'policia' | 'tels'

export interface Acao {
  id: AcaoId
  grupo: 'micro' | 'macro'
  titulo: string
  porque: string
  quem: string
  prazo: string
  base: string
  disponibilidade: 'hoje' | 'roadmap'
  passos: Passo[]
  /* Com `tela`, o celular usa documento_titulo como título do aviso (push) ou valor do Pix (pix),
     e documento como texto do aviso. Combinado com P2; o contrato não tem campo próprio para isso. */
  documento_titulo: string | null
  documento: string | null
  tela: 'pix' | 'push' | null
  efeito: Efeito
  executada_em: string | null
}

export interface ExecucaoEntrada {
  cliente_id: ClienteId
  rede: string
  analista: string
  passos: boolean[]
}

export interface Execucao {
  id: string
  rede: string
  acao_id: AcaoId
  analista: string
  executada_em: string
}

/* Agente de detecção: Pix suspeitos dos clientes, sem relato da vítima (POST /transacoes, GET /alertas). */
export interface Alerta {
  id: string
  criado_em: string
  status: 'novo' | 'confirmado' | 'descartado'
  risco: 'alto' | 'medio'
  score: number
  rede: string | null
  motivos: string[]
  cliente_nome: string | null
  cliente_idade: number | null
  valor: number
  chave_mascarada: string
  quando: string
  caso_id: string | null
  analista: string | null
  decidido_em: string | null
}

export interface DecisaoEntrada {
  cliente_id: ClienteId
  analista: string
  decisao: 'confirmar' | 'descartar'
}

export interface Simulacao {
  transacao: { nome_cliente: string | null; valor: number } | null
  alerta: Alerta | null
  restantes: number
}
