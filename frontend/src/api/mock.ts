/* Back simulado no navegador. Latências curtas para a demo parecer real. */
import type { Api } from './tipos'
import type { Alerta } from '../types/contrato'
import type { Anexo } from '../types/contrato'
import { ErroApi } from './tipos'
import * as m from './mock/motor'
import { CLIENTE } from '../lib/formatos'
import { RELATO_COM_PRINT } from '../dados/relatosDemo'

const alertas: Alerta[] = []
let cursor = 0
type PixDemo = { nome: string; idade: number; valor: number; chave: string; risco?: 'alto' | 'medio'; rede?: string; motivos?: string[] }
const ROTEIRO_PIX: PixDemo[] = [
  { nome: 'Lucas T.', idade: 35, valor: 120, chave: 'luc***@exemplo.com' },
  { nome: 'Rita M.', idade: 67, valor: 2300, chave: 'seg***@exemplo.com', risco: 'alto', rede: 'LK-07', motivos: ['Chave de destino aparece em 6 relatos da rede LK-07', 'Cliente com 67 anos, perfil das vítimas', 'Primeiro Pix para este destino', 'Valor 5× acima do habitual'] },
  { nome: 'Ana P.', idade: 29, valor: 80, chave: '****8f21' },
  { nome: 'Jorge A.', idade: 58, valor: 1900, chave: 'Ag 0001 · ****0074', risco: 'alto', rede: 'LK-07', motivos: ['Chave de destino aparece em 4 relatos da rede LK-07', 'Destino é conta laranja no Citibank'] },
  { nome: 'Irene G.', idade: 71, valor: 4000, chave: '****c0de', risco: 'medio', motivos: ['Cliente com 71 anos, perfil das vítimas', 'Primeiro Pix para este destino', 'Valor 8× acima do habitual', '3 Pix na última hora'] },
  { nome: 'Paulo R.', idade: 44, valor: 45, chave: 'pau***@exemplo.com' },
]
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
  async resetDemo() { base(); await espera(200); m.resetDemo(); anexos.clear(); alertas.length = 0; cursor = 0 },
  async listarAlertas() { await espera(80); return [...alertas].sort((a, b) => Number(b.status === 'novo') - Number(a.status === 'novo') || b.criado_em.localeCompare(a.criado_em)) },
  async decidirAlerta(id, e) {
    await espera(200)
    const a = alertas.find((x) => x.id === id)
    if (!a) throw new ErroApi('Alerta não encontrado.', 404)
    if (a.status === 'novo') Object.assign(a, { status: e.decisao === 'confirmar' ? 'confirmado' : 'descartado', analista: e.analista, decidido_em: new Date().toISOString() })
    return a
  },
  async simularDemo() {
    await espera(150)
    const t = ROTEIRO_PIX[cursor]
    if (!t) return { transacao: null, alerta: null, restantes: 0 }
    cursor++
    const agora = new Date().toISOString()
    const alerta: Alerta | null = t.risco ? { id: String(Date.now()) + cursor, criado_em: agora, status: 'novo', risco: t.risco, score: t.risco === 'alto' ? 0.85 : 0.45, rede: t.rede ?? null, motivos: t.motivos!, cliente_nome: t.nome, cliente_idade: t.idade, valor: t.valor, chave_mascarada: t.chave, quando: agora, caso_id: null, analista: null, decidido_em: null } : null
    if (alerta) alertas.push(alerta)
    return { transacao: { nome_cliente: t.nome, valor: t.valor }, alerta, restantes: ROTEIRO_PIX.length - cursor }
  },
}
