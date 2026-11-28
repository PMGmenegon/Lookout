import type { CasoRede, Indicador, Rede } from '../../../types/contrato'
import { CLIENTE } from '../../../lib/formatos'

export type TipoNo = 'tel' | 'caso' | 'conta' | 'inst'
export interface NoMapa { id: string; tipo: TipoNo; col: 0 | 1 | 2 | 3; x: number; y: number; r: number; atraso: number; caso?: CasoRede; ind?: Indicador; raiz?: boolean; proprio?: boolean; nome?: string }
export interface ArestaMapa { id: string; de: string; para: string; tipo: 'tel' | 'chave' | 'inst' | 'rot'; d: string; atraso: number }
export interface LayoutRede { w: number; h: number; nos: NoMapa[]; arestas: ArestaMapa[]; colunas: { x: number; titulo: string }[]; fim: number }

/* Símbolos em viewBox 24×24 (desenhados em branco sobre o ponto colorido). */
export const ICONE = {
  vitima: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0z',
  golpista: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z',
  laranja: 'M3 7a2 2 0 0 1 2-2h13v3h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm13 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  banco: 'M12 2 2 7v2h20V7zM4 10v8h3v-8zm6.5 0v8h3v-8zM17 10v8h3v-8zM2 20v2h20v-2z',
}

const cronologia = (a: CasoRede, b: CasoRede) => a.dia - b.dia || a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id)
const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

export function montarLayout(rede: Rede): LayoutRede {
  const w = 1000, xs = [120, 400, 680, 900] as const
  const colunas = ['Golpistas', 'Vítimas', 'Contas recebedoras', 'Instituições'].map((titulo, i) => ({ x: xs[i], titulo }))
  const cron = [...rede.casos].sort(cronologia)
  const passo = Math.max(40, Math.min(110, 2400 / Math.max(1, cron.length)))
  const tempo = new Map(cron.map((c, i) => [c.id, 250 + i * passo]))
  const telefones = rede.indicadores.filter((i) => i.tipo === 'telefone' && cron.some((c) => c.telefone_id === i.id))
    .sort((a, b) => cron.findIndex((c) => c.telefone_id === a.id) - cron.findIndex((c) => c.telefone_id === b.id))
  const indiceTel = new Map(telefones.map((i, n) => [i.id, n]))
  const comTel = cron.filter((c) => c.telefone_id && indiceTel.has(c.telefone_id))
    .sort((a, b) => indiceTel.get(a.telefone_id!)! - indiceTel.get(b.telefone_id!)! || cronologia(a, b))
  const linhasTel = new Map(comTel.map((c, i) => [c.id, i]))
  const posicaoCaso = (c: CasoRede) => {
    if (linhasTel.has(c.id)) return linhasTel.get(c.id)!
    const parceiros = rede.roteiros.flatMap((r) => r.a === c.id ? [r.b] : r.b === c.id ? [r.a] : [])
      .map((id) => linhasTel.get(id)).filter((i): i is number => i != null)
    return parceiros.length ? media(parceiros) : Infinity
  }
  const casos = [...cron].sort((a, b) => posicaoCaso(a) - posicaoCaso(b) || cronologia(a, b))
  const linhas = new Map(casos.map((c, i) => [c.id, i]))
  const chaves = rede.indicadores.filter((i) => i.tipo === 'chave_pix' && casos.some((c) => c.chave_id === i.id))
    .sort((a, b) => media(casos.filter((c) => c.chave_id === a.id).map((c) => linhas.get(c.id)!))
      - media(casos.filter((c) => c.chave_id === b.id).map((c) => linhas.get(c.id)!)))
  const instituicoes = [true, false].filter((proprio) => chaves.some((i) => i.conta_propria === proprio))
  const h = Math.max(420, 100 + Math.max(telefones.length, casos.length, chaves.length, instituicoes.length) * 26)
  const ys = (n: number) => {
    const gap = n > 1 ? Math.min(64, (h - 100) / (n - 1)) : 0
    return Array.from({ length: n }, (_, i) => (h + 40) / 2 + (i - (n - 1) / 2) * gap)
  }
  const uso = (id: string, campo: 'telefone_id' | 'chave_id') => casos.filter((c) => c[campo] === id)
  const nos: NoMapa[] = [
    ...telefones.map((ind, i): NoMapa => ({ id: ind.id, tipo: 'tel', col: 0, x: xs[0], y: ys(telefones.length)[i], r: 13, ind,
      atraso: Math.max(0, Math.min(...uso(ind.id, 'telefone_id').map((c) => tempo.get(c.id)!)) - 150) })),
    ...casos.map((caso, i): NoMapa => ({ id: caso.id, tipo: 'caso', col: 1, x: xs[1], y: ys(casos.length)[i],
      r: caso.id === rede.caso_raiz ? 13 : 9, atraso: tempo.get(caso.id)! + 200, caso, raiz: caso.id === rede.caso_raiz, proprio: caso.proprio })),
    ...chaves.map((ind, i): NoMapa => ({ id: ind.id, tipo: 'conta', col: 2, x: xs[2], y: ys(chaves.length)[i], r: 12, ind,
      atraso: Math.min(...uso(ind.id, 'chave_id').map((c) => tempo.get(c.id)! + 450)) })),
  ]
  const porId = new Map(nos.map((n) => [n.id, n]))
  instituicoes.forEach((proprio) => {
    const contas = chaves.filter((i) => i.conta_propria === proprio).map((i) => porId.get(i.id)!.y)
    const no: NoMapa = { id: proprio ? 'inst:cliente' : 'inst:outras', tipo: 'inst', col: 3, x: xs[3],
      y: media(contas), r: 17, atraso: 0, proprio, nome: proprio ? CLIENTE.nome : 'Outras instituições' }
    nos.push(no); porId.set(no.id, no)
  })
  const inst = nos.filter((n) => n.tipo === 'inst')
  if (inst.length === 2 && Math.abs(inst[0].y - inst[1].y) < 70) {
    const centro = Math.max(105, Math.min(h - 65, (inst[0].y + inst[1].y) / 2))
    const sinal = inst[0].y <= inst[1].y ? -1 : 1
    inst[0].y = centro + sinal * 35; inst[1].y = centro - sinal * 35
  }
  const arestas: ArestaMapa[] = []
  const ligar = (de: string, para: string, tipo: ArestaMapa['tipo'], atraso: number) => {
    const a = porId.get(de), b = porId.get(para)
    if (!a || !b) return
    const x1 = a.x + a.r, x2 = b.x - b.r, mx = (x1 + x2) / 2, k = 50 + Math.abs(a.y - b.y) * .15
    const d = tipo === 'rot' ? `M ${a.x} ${a.y} C ${a.x - k} ${a.y}, ${a.x - k} ${b.y}, ${b.x} ${b.y}`
      : `M ${x1} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${x2} ${b.y}`
    arestas.push({ id: `${tipo}:${de}:${para}`, de, para, tipo, d, atraso })
  }
  casos.forEach((c) => {
    const t = tempo.get(c.id)!
    if (c.telefone_id) ligar(c.telefone_id, c.id, 'tel', t)
    if (c.chave_id) ligar(c.id, c.chave_id, 'chave', t + 300)
  })
  chaves.forEach((i) => ligar(i.id, i.conta_propria ? 'inst:cliente' : 'inst:outras', 'inst', porId.get(i.id)!.atraso + 100))
  rede.roteiros.forEach((r) => {
    if (tempo.has(r.a) && tempo.has(r.b)) ligar(r.a, r.b, 'rot', Math.max(tempo.get(r.a)!, tempo.get(r.b)!) + 400)
  })
  return { w, h, nos, arestas, colunas, fim: Math.max(0, ...nos.map((n) => n.atraso), ...arestas.map((a) => a.atraso)) + 600 }
}
