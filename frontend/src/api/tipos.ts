import type {
  Acao, AcaoId, Alerta, Anexo, CasoDetalhe, DecisaoEntrada, Simulacao, CasoEntrada, Execucao, ExecucaoEntrada, GrafoCaso, ItemCaixa, Rede, RedeResumo,
} from '../types/contrato'

/** Tudo o que as telas pedem ao back (ESPECIFICACAO §8). mock.ts e http.ts implementam igual. */
export interface Api {
  listarCasos(): Promise<ItemCaixa[]>
  criarCaso(e: CasoEntrada): Promise<CasoDetalhe>
  obterCaso(id: string): Promise<CasoDetalhe>
  grafoCaso(id: string): Promise<GrafoCaso>
  anexosCaso(id: string): Promise<Anexo[]>
  listarRedes(): Promise<RedeResumo[]>
  obterRede(codigo: string): Promise<Rede>
  obterAcoes(codigo: string): Promise<Acao[]>
  executarAcao(id: AcaoId, e: ExecucaoEntrada): Promise<Execucao>
  resetDemo(): Promise<void>
  listarAlertas(): Promise<Alerta[]>
  decidirAlerta(id: string, e: DecisaoEntrada): Promise<Alerta>
  simularDemo(): Promise<Simulacao>
}

/** Erro com mensagem pronta para o analista. */
export class ErroApi extends Error {
  status: number
  constructor(mensagem: string, status = 0) {
    super(mensagem)
    this.status = status
  }
}
