/* Back simulado no navegador. Latências curtas para a demo parecer real. */
import type { Api } from './tipos'
import type { Anexo } from '../types/contrato'
import { ErroApi } from './tipos'
import * as m from './mock/motor'
import { CLIENTE } from '../lib/formatos'
import { RELATO_COM_PRINT } from '../dados/relatosDemo'

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const anexos = new Map<string, Anexo[]>() // o mock guarda os prints só na memória do navegador
let pronto = false
const base = () => {
  if (!pronto) { m.semear(); pronto = true }
}

export const apiMock: Api = {
  async listarCasos() { base(); await espera(120); return m.listarCasos() },
  async criarCaso(e) {
    base()
    if (e.relato.trim().length < 20) {
      await espera(250)
      // O mock não lê imagem: só o back real transcreve o print.
      throw new ErroApi(e.prints?.length ? 'No modo simulado, cole também o texto do relato.' : 'O relato está muito curto. Cole o texto completo que a vítima enviou.', 422)
    }
    await espera(1500 + Math.random() * 700)
    const comPrintDemo = e.prints?.some((p) => p.mime === 'image/png' && p.dados === RELATO_COM_PRINT.prints[0].dados)
    const d = m.criarCaso(e.relato, { nome: e.nome_vitima, idade: e.idade_vitima, canal: e.canal_entrada }, comPrintDemo)
    if (e.prints?.length) anexos.set(d.caso_id, e.prints.map((x, i) => ({ ordem: i + 1, ...x })))
    return d
  },
  async obterCaso(id) {
    base(); await espera(120)
    const c = m.acharCaso(id)
    if (!c || c.cliente_id !== CLIENTE.id) throw new ErroApi('Caso não encontrado.', 404) // regra 3
    return m.detalhe(c)
  },
  async grafoCaso(id) { base(); await espera(150); return m.grafo(id) },
  async anexosCaso(id) {
    base(); await espera(80)
    const c = m.acharCaso(id)
    if (!c || c.cliente_id !== CLIENTE.id) throw new ErroApi('Caso não encontrado.', 404) // regra 3
    return anexos.get(id) ?? []
  },
  async listarRedes() { base(); await espera(80); return m.listarRedes() },
  async obterRede(codigo) {
    base(); await espera(200)
    const r = m.obterRede(codigo)
    if (!r) throw new ErroApi('Rede não encontrada.', 404)
    return r
  },
  async obterAcoes(codigo) {
    base(); await espera(150)
    const a = m.obterAcoes(codigo)
    if (!a) throw new ErroApi('Rede não encontrada.', 404)
    return a
  },
  async executarAcao(id, e) {
    base(); await espera(300)
    if (!e.passos.length || !e.passos.every(Boolean)) throw new ErroApi('Marque todos os passos antes de registrar.', 422)
    return m.executar(e.rede, id, e.analista)
  },
  async resetDemo() { base(); await espera(200); m.resetDemo(); anexos.clear() },
}
