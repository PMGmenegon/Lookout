/* Back simulado: porte das seções §3–§7 do protótipo (lookout.html).
   Guarda a "verdade completa" e só devolve o contrato, já com o filtro de privacidade (regra 3).
   No real: dados/gerar_redes.py + backend/app/{casos,redes,acoes}.py. */
import type {
  Acao, AcaoId, CasoDetalhe, CasoRede, ClienteId, Efeito, GrafoCaso, Indicador, ItemCaixa,
  LigacaoResumo, Motivo, Nivel, RegistroCaso, Rede, RedeResumo, StatusRede, TipoChave, Tipologia,
} from '../../types/contrato'
import { brl, CLIENTE, DIAS, mascChave, mascFone, TIPO } from '../../lib/formatos'
import { RELATO_COM_PRINT, RELATOS_DEMO } from '../../dados/relatosDemo'

const ROTEIRO_LIMIAR = 0.8

/* ---------- §3 redes fictícias ---------- */
export interface DefRede {
  codigo: string; nome: string; titulo: string; tipologia: Tipologia; seed: number; atraso?: number
  ddds: string[]; telAtual: string; pref: string[]; horas: [number, number]; idades: [number, number]
  base: number; cresc: number; roteiro: string; publico: { n: number; desc: string }
  push: { t: string; x: string }; pix: { v: string; x: string }
}
export const REDES: DefRede[] = [
  { codigo: 'LK-07', nome: 'Falsa central', titulo: 'falsa central com “conta segura”', tipologia: 'falsa_central', seed: 7, ddds: ['83', '83', '83', '84', '81', '83'], telAtual: '+5583998120050', pref: ['supo', 'atend', 'seg'], horas: [9, 12], idades: [56, 75], base: 1900, cresc: 1.4,
    roteiro: 'Golpista diz ser da segurança do banco, alega compra suspeita no cartão em outro estado e induz a vítima a transferir o saldo para uma conta “segura”.',
    publico: { n: 3412, desc: '55 anos ou mais, DDD 81 a 84' }, push: { t: 'Atenção a ligações falsas', x: 'Estão ligando em nome do banco para pedir que você mova seu saldo. A gente nunca faz isso. Desligue e fale com a gente pelo app.' }, pix: { v: 'R$ 2.500,00', x: 'Esta chave aparece em relatos de golpe de falsa central. O banco nunca pede para você mover seu dinheiro para uma “conta segura”.' } },
  { codigo: 'LK-11', atraso: 2, nome: 'Falso parente', titulo: 'falso filho com “número novo”', tipologia: 'falso_parente', seed: 11, ddds: ['81', '81', '82', '81', '83', '81'], telAtual: '+5581987650031', pref: ['cobr', 'receb', 'financ'], horas: [13, 19], idades: [49, 70], base: 1500, cresc: 0.9,
    roteiro: 'Golpista usa número novo com a foto de um filho, diz que trocou de celular e pede pagamento urgente de uma conta “dele”.',
    publico: { n: 5120, desc: '50 anos ou mais, DDD 81 a 84' }, push: { t: 'Parente com número novo?', x: 'Se alguém da família escrever de um número novo pedindo dinheiro, ligue para o número antigo antes de qualquer Pix.' }, pix: { v: 'R$ 1.900,00', x: 'Esta chave aparece em relatos do golpe do falso parente. Antes de pagar, ligue para seu parente no número que você já conhece.' } },
  { codigo: 'LK-19', atraso: 4, nome: 'Falsa venda', titulo: 'loja falsa de eletrônicos', tipologia: 'falsa_venda', seed: 19, ddds: ['81', '81', '11', '81', '81', '81'], telAtual: '+5581991230032', pref: ['loja', 'store', 'ofert'], horas: [12, 22], idades: [21, 45], base: 1800, cresc: 1.1,
    roteiro: 'Perfil falso anuncia eletrônicos bem abaixo do preço, fecha a venda pelo WhatsApp, recebe por Pix e envia rastreio falso.',
    publico: { n: 6480, desc: '18 a 45 anos, com compras recentes por Pix' }, push: { t: 'Preço bom demais?', x: 'Loja que só aceita Pix para pessoa física e cobra muito abaixo do mercado costuma ser golpe.' }, pix: { v: 'R$ 2.800,00', x: 'Esta chave aparece em relatos de lojas falsas. Confira se a loja existe antes de pagar.' } },
  { codigo: 'LK-15', atraso: 6, nome: 'Falso emprego', titulo: 'tarefas com “taxa de saque”', tipologia: 'falso_emprego', seed: 15, ddds: ['83', '11', '83', '21', '83', '83'], telAtual: '+5584996540033', pref: ['tarefa', 'bonus', 'premio'], horas: [18, 23], idades: [19, 34], base: 1300, cresc: 1.8,
    roteiro: 'Golpista oferece renda extra por tarefas, paga pouco no início e depois cobra depósitos para “liberar” os ganhos.',
    publico: { n: 8930, desc: '18 a 35 anos' }, push: { t: 'Trabalho que cobra para pagar é golpe', x: 'Proposta de ganhar por tarefas que pede depósito para liberar saque é golpe.' }, pix: { v: 'R$ 1.500,00', x: 'Esta chave aparece em relatos de falso emprego. Nenhuma empresa séria cobra para liberar seu pagamento.' } },
]
const NOMES = ['Rita M.', 'Jorge A.', 'Sônia P.', 'Paulo R.', 'Teresa L.', 'Nelson F.', 'Vera C.', 'Carlos D.', 'Lia B.', 'Otávio S.', 'Irene G.', 'Davi N.']

export interface CasoDb {
  id: string; cliente_id: ClienteId; d: number; criado_em: string; valor: number | null
  telefone: string | null; chave: string | null; tipo_chave: TipoChave; tipologia: Tipologia
  rede: string | null; nome: string | null; idade: number | null; relato: string
  registro?: RegistroCaso; demoId?: string; canalEntrada?: string | null; rotPara?: string; rotScore?: number
}

const rng = (seed: number) => {
  let s = seed * 9301 + 49297
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const dataDia = (d: number) => { const x = new Date(); x.setDate(x.getDate() - (DIAS - 1 - d)); return x }
const iso = (d: number, h = 10, m = 0) => { const x = dataDia(d); x.setHours(h, m, 0, 0); return x.toISOString() }
let _u = 1
const uid = () => crypto.randomUUID?.() ?? ((Date.now() % 1e6) * 97 + _u++ * 7919).toString(16) + Math.random().toString(16).slice(2, 10)
const soma = (a: { valor: number | null }[]) => a.reduce((s, c) => s + (c.valor || 0), 0)
const tipoChaveDe = (v: string): TipoChave => (v.startsWith('conta:') ? 'conta' : v.includes('@') ? 'email' : v.startsWith('+') ? 'telefone' : 'aleatoria')

function gerarCasosRede(R: DefRede): CasoDb[] {
  const r = rng(R.seed), N = 22, hx = () => Math.floor(r() * 0xffffff).toString(16).padStart(6, '0')
  const tels = [...Array(6)].map((_, i) => (i === 5 ? R.telAtual : `+55${R.ddds[i]}9${String(8700 + R.seed * 13 + i * 41).slice(-4)}00${String(10 + R.seed + i).padStart(2, '0')}`))
  const tipos = ['email', 'celular', 'aleatoria', 'email', 'conta', 'aleatoria', 'email', 'conta', 'aleatoria']
  const chaves = tipos.map((t, i) =>
    t === 'email' ? `${R.pref[i % 3]}${R.seed}${i}@exemplo.com`
      : t === 'celular' ? `+5511987${String(R.seed).padStart(2, '0')}00${String(i).padStart(2, '0')}`
        : t === 'conta' ? `conta:0001-00${String(R.seed + 60 + i).slice(-2)}`
          : `${hx()}e2-0000-4a1b-8c2d-0000000000${String(R.seed + i).padStart(2, '0')}`)
  const casos: CasoDb[] = []
  let nn = R.seed % NOMES.length
  for (let i = 0; i < N; i++) {
    const d0 = Math.round((i * 17) / (N - 1)), d = Math.max(0, d0 - (R.atraso || 0)), own = i % 4 === 2 || r() < 0.08
    const k = [2, 4, 7, 8, 10, 13, 14, 17].filter((b) => b <= d0).length
    casos.push({
      id: hx() + hx(), cliente_id: own ? CLIENTE.id : (`inst_${'bcde'[Math.floor(r() * 4)]}` as ClienteId), d,
      criado_em: iso(d, R.horas[0] + Math.floor(r() * (R.horas[1] - R.horas[0])), Math.floor(r() * 60)),
      valor: Math.round((R.base * (1 + (R.cresc * d) / 18) * (0.75 + 0.5 * r())) / 100) * 100,
      telefone: tels[Math.min(5, Math.floor((d0 * 6) / 18))], chave: chaves[k], tipo_chave: tipoChaveDe(chaves[k]),
      tipologia: R.tipologia, rede: R.codigo, nome: own ? NOMES[nn++ % NOMES.length] : null,
      idade: own ? R.idades[0] + Math.floor(r() * (R.idades[1] - R.idades[0])) : null,
      relato: own ? 'Relato registrado no atendimento.' : '', canalEntrada: own ? 'Atendimento' : null,
    })
  }
  // 2 casos que só a IA liga (número e chave próprios, roteiro igual)
  ;([[11 - (R.atraso || 0), 0.86], [14 - (R.atraso || 0), 0.84]] as const).forEach(([d, sim], j) => {
    const alvo = casos.slice().sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d))[0]
    casos.push({
      id: hx() + hx(), cliente_id: j ? 'inst_d' : 'inst_c', d, criado_em: iso(d, R.horas[0] + 1),
      valor: Math.round((R.base * (1 + (R.cresc * d) / 18)) / 100) * 100,
      telefone: `+55${R.ddds[j]}9${String(6100 + R.seed * 7 + j).slice(-4)}00${String(80 + j + (R.seed % 10)).slice(-2)}`,
      chave: `${hx()}a9-0000-4b2c-9d3e-0000000000${String(40 + j + (R.seed % 10)).slice(-2)}`, tipo_chave: 'aleatoria',
      tipologia: R.tipologia, rede: R.codigo, nome: null, idade: null, relato: '', rotPara: alvo.id, rotScore: sim,
    })
  })
  return casos
}

/* ---------- §4 IA simulada (no real: Gemini em backend/app/ia/) ---------- */
const ROT_GD = REDES[0].roteiro
export const REG_DEMO: Record<string, () => RegistroCaso> = {
  [RELATO_COM_PRINT.id]: () => ({
    contato: { telefone: '+5511912345678', telefone_bruto: '(11) 91234-5678', canal: 'ligacao', tipologia: 'falsa_central', se_apresentou_como: 'Central do banco', roteiro_resumo: 'Falsa central alega clonagem do cartão e induz a vítima a fazer um Pix.' },
    dinheiro: { chave_pix: 'suporte@exemplo.invalid', tipo_chave: 'email', banco_destino: null, nome_recebedor: null, valor: 350, data_hora: iso(DIAS - 2, 15, 10) },
    confianca: { telefone: 1, canal: 1, tipologia: 1, chave_pix: 1, valor: 1, data_hora: 0.9 },
  }),
  maria: () => ({ contato: { telefone: '+5583998120050', telefone_bruto: '(83) 99812-0050', canal: 'ligacao', tipologia: 'falsa_central', se_apresentou_como: 'Central do banco', roteiro_resumo: ROT_GD }, dinheiro: { chave_pix: 'suporte.protecao@exemplo.com', tipo_chave: 'email', banco_destino: null, nome_recebedor: null, valor: 2000, data_hora: iso(DIAS - 2, 15) }, confianca: { telefone: 0.97, canal: 0.95, tipologia: 0.93, chave_pix: 0.96, valor: 0.9, data_hora: 0.72 } }),
  joao: () => ({ contato: { telefone: '+5583998120050', telefone_bruto: '83 9 9812 0050', canal: 'ligacao', tipologia: 'falsa_central', se_apresentou_como: 'Setor de segurança do banco', roteiro_resumo: ROT_GD }, dinheiro: { chave_pix: '+5511987650012', tipo_chave: 'telefone', banco_destino: null, nome_recebedor: null, valor: 3500, data_hora: iso(DIAS - 1, 9) }, confianca: { telefone: 0.95, canal: 0.96, tipologia: 0.92, chave_pix: 0.9, valor: 0.98, data_hora: 0.6 } }),
  ana: () => ({ contato: { telefone: '+5583988770051', telefone_bruto: '(83) 98877-0051', canal: 'ligacao', tipologia: 'falsa_central', se_apresentou_como: 'Antifraude do banco', roteiro_resumo: 'Golpista diz ser do antifraude do banco, alega cartão clonado e compra em outro estado e pede que a vítima passe todo o dinheiro para uma conta temporária.' }, dinheiro: { chave_pix: '7f3c9a2e-0000-4b1d-9e55-000000000051', tipo_chave: 'aleatoria', banco_destino: null, nome_recebedor: null, valor: 1200, data_hora: null }, confianca: { telefone: 0.96, canal: 0.94, tipologia: 0.88, chave_pix: 0.93, valor: 0.82, data_hora: 0 } }),
}
/** Ana só se liga por roteiro: Maria .87, João .84 e os 2 casos mais recentes da LK-07 */
export const ROT_DEMO: Record<string, { rede: string; sim: Record<string, number>; recentes: number[] }> = {
  ana: { rede: 'LK-07', sim: { maria: 0.87, joao: 0.84 }, recentes: [0.83, 0.82] },
}
export const AVULSOS = [
  { nome: 'Cláudia R.', canal: 'Chat do app', d: DIAS - 2, relato: 'paguei um boleto de um site de loja e nunca chegou nada, o boleto era falso', tipologia: 'falsa_venda' as Tipologia, valor: 640, chave: null as string | null },
  { nome: 'Helena V.', canal: 'Agência', d: DIAS - 3, relato: 'investi numa plataforma que prometia 3% ao dia, mandei 7.400 por pix e o site saiu do ar', tipologia: 'falso_investimento' as Tipologia, valor: 7400, chave: 'invest.rapido@exemplo.com' },
]

const norm = (s: string) => s.trim().replace(/\s+/g, ' ')
export function extrair(relato: string, comPrintDemo = false): { registro: RegistroCaso; demoId: string | null } {
  const d = (comPrintDemo ? [...RELATOS_DEMO, RELATO_COM_PRINT] : RELATOS_DEMO).find((x) => norm(x.relato) === norm(relato))
  if (d) return { registro: REG_DEMO[d.id](), demoId: d.id }
  const t = relato.toLowerCase()
  const tm = relato.match(/\(?\b\d{2}\)?[\s-]?9?\s?\d{4}[\s-]?\d{4}\b/), td = tm ? tm[0].replace(/\D/g, '') : ''
  const email = relato.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0]?.toLowerCase() ?? null
  let valor: number | null = null, cv = 0
  const rs = relato.match(/R\$\s*([\d.]+(?:,\d{1,2})?)/i), mil = t.match(/(\d+)\s*mil\b/), uns = t.match(/\b(?:uns|umas|mandei|transferi|paguei)\s+(?:r\$\s*)?(\d{2,6})\b/)
  if (rs) { valor = +rs[1].replace(/\./g, '').replace(',', '.'); cv = 0.7 } else if (mil) { valor = +mil[1] * 1000; cv = 0.6 } else if (uns) { valor = +uns[1]; cv = 0.45 }
  const canal = /zap|whats/.test(t) ? 'whatsapp' : /ligou|ligaram|ligação|ligacao/.test(t) ? 'ligacao' : /sms/.test(t) ? 'sms' : /instagram|facebook/.test(t) ? 'rede_social' : 'desconhecido'
  const tip: Tipologia = /filh[oa]|m[ãa]e\b|parente|n[úu]mero novo/.test(t) ? 'falso_parente' : /central|banco|cart[ãa]o/.test(t) ? 'falsa_central' : /vaga|emprego|tarefa/.test(t) ? 'falso_emprego' : /compra|loja|an[úu]ncio/.test(t) ? 'falsa_venda' : /invest|render/.test(t) ? 'falso_investimento' : 'outro'
  const tel = td.length === 10 || td.length === 11 ? '+55' + td : null
  return {
    demoId: null,
    registro: {
      contato: { telefone: tel, telefone_bruto: tm?.[0] ?? null, canal, tipologia: tip, se_apresentou_como: tip === 'falso_parente' ? 'Parente' : null, roteiro_resumo: tip === 'outro' ? '' : `Golpe do tipo ${TIPO[tip].toLowerCase()} descrito pela vítima.` },
      dinheiro: { chave_pix: email, tipo_chave: email ? 'email' : 'desconhecida', banco_destino: null, nome_recebedor: null, valor, data_hora: null },
      confianca: { telefone: tel ? 0.55 : 0, canal: canal === 'desconhecido' ? 0 : 0.6, tipologia: tip === 'outro' ? 0.2 : 0.5, chave_pix: email ? 0.55 : 0, valor: cv, data_hora: 0 },
    },
  }
}

/* ---------- §5 base e ligações ---------- */
export const db = {
  casos: [] as CasoDb[],
  rot: [] as { a: string; b: string; score: number }[],
  exec: {} as Record<string, Partial<Record<AcaoId, { id: string; analista: string; em: string }>>>,
}

export function semear() {
  db.casos = []
  db.rot = []
  db.exec = {}
  REDES.forEach((R) => {
    gerarCasosRede(R).forEach((c) => {
      db.casos.push(c)
      if (c.rotPara) db.rot.push({ a: c.id, b: c.rotPara, score: c.rotScore! })
    })
    db.exec[R.codigo] = {}
  })
  AVULSOS.forEach((a) =>
    db.casos.push({ id: uid(), cliente_id: CLIENTE.id, d: a.d, criado_em: iso(a.d, 11), valor: a.valor, telefone: null, chave: a.chave, tipo_chave: a.chave ? 'email' : 'desconhecida', tipologia: a.tipologia, rede: null, nome: a.nome, idade: null, relato: a.relato, canalEntrada: a.canal }))
  // redes já em contenção (estado de partida)
  const pre: Record<string, AcaoId[]> = { 'LK-19': ['bloqueio', 'dict', 'rc6', 'coaf', 'pix'], 'LK-15': ['bloqueio', 'med', 'dict', 'rc6', 'coaf', 'policia', 'pix', 'push'] }
  Object.entries(pre).forEach(([cod, ids]) =>
    ids.forEach((id, i) => {
      const x = new Date(); x.setHours(9 + Math.floor(i / 2), 10 + i * 7, 0, 0)
      db.exec[cod][id] = { id: uid(), analista: 'Ana Ribeiro', em: x.toISOString() }
    }))
}

/** Remove os relatos do palco e as execuções da LK-07 (= reset_demo.py). */
export function resetDemo() {
  const demo = new Set(db.casos.filter((c) => c.demoId).map((c) => c.id))
  db.casos = db.casos.filter((c) => !demo.has(c.id))
  db.rot = db.rot.filter((r) => !demo.has(r.a) && !demo.has(r.b))
  db.exec['LK-07'] = {}
}

const regDe = (c: CasoDb): RegistroCaso =>
  c.registro ?? {
    contato: { telefone: c.telefone, telefone_bruto: null, canal: 'ligacao', tipologia: c.tipologia, se_apresentou_como: null, roteiro_resumo: REDES.find((r) => r.codigo === c.rede)?.roteiro ?? '' },
    dinheiro: { chave_pix: c.chave, tipo_chave: c.tipo_chave, banco_destino: null, nome_recebedor: null, valor: c.valor, data_hora: c.criado_em },
    confianca: { telefone: 0.9, canal: 0.9, tipologia: 0.9, chave_pix: 0.9, valor: 0.9, data_hora: 0.8 },
  }

/** Ligações exatas por indicador + roteiro, sem repetir ligação exata (regra 7.2.5). Telefone ganha da chave. */
function ligacoesDe(c: CasoDb) {
  const out = new Map<string, { o: CasoDb; motivo: Motivo; score: number }>()
  db.casos.forEach((o) => {
    if (o.id === c.id) return
    const m: Motivo | null = c.telefone && o.telefone === c.telefone ? 'telefone' : c.chave && o.chave === c.chave ? 'chave_pix' : null
    if (m) out.set(o.id, { o, motivo: m, score: 1 })
  })
  db.rot.forEach((r) => {
    const oid = r.a === c.id ? r.b : r.b === c.id ? r.a : null
    if (oid && !out.has(oid)) {
      const o = db.casos.find((x) => x.id === oid)
      if (o) out.set(oid, { o, motivo: 'roteiro', score: r.score })
    }
  })
  return [...out.values()]
}

const meu = (c: CasoDb) => c.cliente_id === CLIENTE.id

export function detalhe(c: CasoDb): CasoDetalhe {
  const ligacoes: LigacaoResumo[] = ligacoesDe(c)
    .map(({ o, motivo, score }) => ({
      caso_id: o.id, caso_id_curto: o.id.slice(0, 6), motivo, score, outro_cliente: !meu(o), tipologia: o.tipologia, criado_em: o.criado_em,
      indicador_mascarado: motivo === 'telefone' ? mascFone(c.telefone!) : motivo === 'chave_pix' ? mascChave(c.chave!) : null,
      nome_vitima: meu(o) ? o.nome : null, rede: o.rede,
    }))
    .sort((a, b) => Number(a.motivo === 'roteiro') - Number(b.motivo === 'roteiro') || b.score - a.score || b.criado_em.localeCompare(a.criado_em))
  return {
    caso_id: c.id, caso_id_curto: c.id.slice(0, 6), cliente_id: c.cliente_id, criado_em: c.criado_em, relato: c.relato,
    nome_vitima: c.nome, idade_vitima: c.idade, canal_entrada: c.canalEntrada ?? null, registro: regDe(c), ligacoes, rede: c.rede,
  }
}

export const acharCaso = (id: string) => db.casos.find((x) => x.id === id)

export function listarCasos(): ItemCaixa[] {
  return db.casos
    .filter(meu)
    .sort((a, b) => b.criado_em.localeCompare(a.criado_em))
    .map((c) => ({ caso_id: c.id, caso_id_curto: c.id.slice(0, 6), nome_vitima: c.nome, canal_entrada: c.canalEntrada ?? null, criado_em: c.criado_em, tipologia: c.tipologia, valor: c.valor, n_ligacoes: ligacoesDe(c).length, rede: c.rede }))
}

export function criarCaso(relato: string, meta: { nome?: string | null; idade?: number | null; canal?: string | null }, comPrintDemo = false): CasoDetalhe {
  const { registro: r, demoId } = extrair(relato, comPrintDemo)
  const c: CasoDb = {
    id: uid(), cliente_id: CLIENTE.id, d: DIAS - 1, criado_em: new Date().toISOString(), valor: r.dinheiro.valor,
    telefone: r.contato.telefone, chave: r.dinheiro.chave_pix, tipo_chave: r.dinheiro.tipo_chave, tipologia: r.contato.tipologia,
    rede: null, nome: meta.nome ?? null, idade: meta.idade ?? null, relato, registro: r, demoId: demoId ?? undefined, canalEntrada: meta.canal ?? null,
  }
  db.casos.push(c)
  const R = demoId ? ROT_DEMO[demoId] : undefined
  if (R) {
    const daRede = db.casos.filter((o) => o.rede === R.rede && !o.demoId).sort((a, b) => b.criado_em.localeCompare(a.criado_em))
    Object.entries(R.sim).forEach(([did, s]) => {
      const o = db.casos.find((x) => x.demoId === did)
      if (o && s >= ROTEIRO_LIMIAR) db.rot.push({ a: c.id, b: o.id, score: s })
    })
    R.recentes.forEach((s, i) => daRede[i] && db.rot.push({ a: c.id, b: daRede[i].id, score: s }))
  }
  // rede do caso: a mais frequente entre os ligados (regra 7.2.6)
  const redes = ligacoesDe(c).map((l) => l.o.rede).filter((x): x is string => !!x)
  c.rede = redes.sort((a, b) => redes.filter((x) => x === b).length - redes.filter((x) => x === a).length)[0] ?? null
  return detalhe(c)
}

/** GET /casos/{id}/grafo — profundidade até 2, sem posições */
export function grafo(id: string): GrafoCaso {
  const prof = new Map([[id, 0]]), fila = [id]
  while (fila.length) {
    const a = fila.shift()!
    if (prof.get(a)! >= 2) continue
    ligacoesDe(acharCaso(a)!).forEach(({ o }) => {
      if (!prof.has(o.id)) { prof.set(o.id, prof.get(a)! + 1); fila.push(o.id) }
    })
  }
  const nodes: GrafoCaso['nodes'] = [], edges: GrafoCaso['edges'] = [], vis = new Set<string>()
  prof.forEach((_, cid) => {
    const c = acharCaso(cid)!
    nodes.push({ id: cid, type: 'caso', proprio: meu(c), label: meu(c) ? c.nome ?? CLIENTE.nome : 'Outra instituição' })
  })
  prof.forEach((_, cid) => {
    const c = acharCaso(cid)!
    ligacoesDe(c).forEach(({ o, motivo }) => {
      if (!prof.has(o.id)) return
      if (motivo === 'roteiro') {
        const k = [cid, o.id].sort().join()
        if (!vis.has(k)) { vis.add(k); edges.push({ source: cid, target: o.id, label: 'roteiro' }) }
        return
      }
      const v = motivo === 'telefone' ? c.telefone! : c.chave!, nid = motivo + ':' + v
      if (!vis.has(nid)) { vis.add(nid); nodes.push({ id: nid, type: motivo, label: motivo === 'telefone' ? mascFone(v) : mascChave(v) }) }
      ;[cid, o.id].forEach((x) => {
        const k = x + '>' + nid
        if (!vis.has(k)) { vis.add(k); edges.push({ source: x, target: nid, label: motivo === 'telefone' ? 'telefone' : 'chave' }) }
      })
    })
  })
  return { nodes, edges }
}

/* ---------- §6 rede ---------- */
interface RedeInterna {
  R: DefRede; cs: CasoDb[]; raiz: CasoDb; nivel: Record<string, Nivel>
  indic: { id: string; tipo: 'tel' | 'chave'; valor: string; conta: boolean }[]
  uso: (id: string) => CasoDb[]; rot: typeof db.rot
}
function montarRede(cod: string): RedeInterna {
  const R = REDES.find((r) => r.codigo === cod)!, cs = db.casos.filter((c) => c.rede === cod)
  const exato = (a: CasoDb, b: CasoDb) => !!((a.telefone && a.telefone === b.telefone) || (a.chave && a.chave === b.chave))
  const raiz =
    cs.filter((c) => c.demoId && ligacoesDe(c).some((l) => l.motivo !== 'roteiro')).sort((a, b) => a.criado_em.localeCompare(b.criado_em))[0] ??
    cs.filter((c) => !c.rotPara).sort((a, b) => b.criado_em.localeCompare(a.criado_em))[0]
  const nivel: Record<string, Nivel> = { [raiz.id]: 1 }
  cs.forEach((c) => { if (c !== raiz && exato(c, raiz)) nivel[c.id] = 2 })
  const fila = Object.keys(nivel)
  while (fila.length) {
    const fid = fila.shift()
    const a = cs.find((x) => x.id === fid)!
    cs.forEach((c) => { if (!nivel[c.id] && exato(a, c)) { nivel[c.id] = 3; fila.push(c.id) } })
  }
  cs.forEach((c) => { if (!nivel[c.id]) nivel[c.id] = 4 })
  const inds = new Map<string, RedeInterna['indic'][number]>()
  cs.forEach((c) => {
    if (c.telefone) inds.set('t:' + c.telefone, { id: 't:' + c.telefone, tipo: 'tel', valor: c.telefone, conta: false })
    if (c.chave) inds.set('k:' + c.chave, { id: 'k:' + c.chave, tipo: 'chave', valor: c.chave, conta: c.chave.startsWith('conta:') })
  })
  const uso = (id: string) => cs.filter((c) => 't:' + c.telefone === id || 'k:' + c.chave === id)
  // indicador só entra se liga 2+ casos ou é do caso raiz
  const indic = [...inds.values()].filter((i) => uso(i.id).length > 1 || uso(i.id).some((c) => c.id === raiz.id))
  const rot = db.rot.filter((r) => cs.some((c) => c.id === r.a) && cs.some((c) => c.id === r.b))
  return { R, cs, raiz, nivel, indic, uso, rot }
}

const nExec = (cod: string) => Object.keys(db.exec[cod] ?? {}).length
export function statusRede(cod: string): StatusRede {
  const n = nExec(cod)
  if (n >= 8) return 'contida'
  if (n >= 5) return 'em contenção'
  return db.casos.some((c) => c.rede === cod && c.d >= DIAS - 2) ? 'crescendo' : 'ativa'
}

export const listarRedes = (): RedeResumo[] =>
  REDES.map((R) => ({ codigo: R.codigo, nome: R.nome, titulo: R.titulo, status: statusRede(R.codigo), n_casos: db.casos.filter((c) => c.rede === R.codigo).length }))

export function obterRede(cod: string): Rede | null {
  if (!REDES.some((r) => r.codigo === cod)) return null
  const N = montarRede(cod), ex = db.exec[cod]
  const casos: CasoRede[] = N.cs.map((c) => ({
    id: c.id, proprio: meu(c), dia: Math.max(0, Math.min(DIAS - 1, c.d)), criado_em: c.criado_em, tipologia: c.tipologia, nivel: N.nivel[c.id],
    telefone_id: c.telefone ? 't:' + c.telefone : null, chave_id: c.chave ? 'k:' + c.chave : null,
    valor: meu(c) ? c.valor : null, nome_vitima: meu(c) ? c.nome : null, idade_vitima: meu(c) ? c.idade : null,
  }))
  const indicadores: Indicador[] = N.indic.map((i) => ({
    id: i.id, tipo: i.tipo === 'tel' ? 'telefone' : 'chave_pix', rotulo: i.tipo === 'tel' ? mascFone(i.valor) : mascChave(i.valor),
    conta_propria: i.conta, contido: !!(i.tipo === 'tel' ? ex.tels : i.conta ? ex.bloqueio : ex.dict),
  }))
  return { codigo: cod, nome: N.R.nome, titulo: N.R.titulo, status: statusRede(cod), caso_raiz: N.raiz.id, roteiro: N.R.roteiro, casos, indicadores, roteiros: N.rot.map((r) => ({ ...r })) }
}

/* ---------- §7 ações (templates; no real em Python) ---------- */
type Modelo = Omit<Acao, 'executada_em'>
export function obterAcoes(cod: string): Acao[] | null {
  if (!REDES.some((r) => r.codigo === cod)) return null
  const { R, cs, raiz, indic } = montarRede(cod), cn = CLIENTE.nome
  const contas = indic.filter((i) => i.conta), lar = cs.filter((c) => c.chave?.startsWith('conta:'))
  const nK = indic.filter((i) => i.tipo === 'chave').length, nT = indic.filter((i) => i.tipo === 'tel').length
  const outras = new Set(cs.filter((c) => !meu(c)).map((c) => c.cliente_id)).size
  const cl = contas.map((i) => '****' + i.valor.slice(-4)).join(' e ') || '—', rv = regDe(raiz)
  const nc = (n: number) => n + (n === 1 ? ' caso' : ' casos')
  const chaveRaiz = rv.dinheiro.chave_pix ? mascChave(rv.dinheiro.chave_pix) : '—'
  const P = (xs: [string, string][]) => xs.map(([texto, sistema]) => ({ texto, sistema }))
  const modelos: Modelo[] = [
    { id: 'bloqueio', grupo: 'micro', titulo: `Bloqueio cautelar das ${contas.length} contas laranja no ${cn}`, porque: `As contas ${cl} receberam ${brl(soma(lar))} de ${lar.length} vítimas da rede ${cod} e repassaram os valores em minutos. Saldo somado agora: R$ 1.340 (simulado).`, quem: `Fraude + PLD do ${cn}`, prazo: 'Agora', base: 'Regulamento do Pix · bloqueio cautelar', disponibilidade: 'hoje', efeito: 'contas', tela: null,
      passos: P([[`Abrir as contas ${cl} e conferir saldo e entradas recentes`, 'Backoffice'], ['Aplicar bloqueio cautelar dos valores ligados aos casos', 'Core bancário'], ['Suspender novas chaves Pix nas contas', 'DICT · canal do cliente'], ['Abrir caso de PLD com a rede anexada', 'Sistema de PLD']]),
      documento_titulo: 'Parecer de bloqueio', documento: `Rede ${cod} · ${R.titulo}\nContas: Ag 0001 ${cl} (clientes ${cn})\nIndício: ${brl(soma(lar))} recebidos de ${lar.length} vítimas, repasse em minutos.\nDecisão: bloqueio cautelar e encaminhamento a PLD.\nResponsável: Ana Ribeiro · Prevenção a fraudes` },
    { id: 'med', grupo: 'micro', titulo: `Abrir MED do caso de hoje (${raiz.nome ?? '#' + raiz.id.slice(0, 6)})`, porque: `Pix de ${brl(rv.dinheiro.valor) ?? 'valor não informado'} para ${chaveRaiz}. Quanto antes a notificação, maior a chance de achar saldo.`, quem: 'Analista de fraude', prazo: 'Hoje (limite de 80 dias)', base: 'MED e MED 2.0 · Regulamento do Pix', disponibilidade: 'hoje', efeito: 'med', tela: null,
      passos: P([['Registrar a contestação com o relato e a ficha', 'Fila MED'], ['Enviar a notificação de infração à recebedora', 'DICT · canal do cliente'], ['Acompanhar a análise da recebedora (até 7 dias)', 'Fila MED'], ['Avisar a cliente do protocolo e do prazo', 'Atendimento']]),
      documento_titulo: 'Resumo da notificação', documento: `Tipo: fraude · ${TIPO[rv.contato.tipologia]}\nValor: ${brl(rv.dinheiro.valor) ?? '—'}\nChave recebedora: ${chaveRaiz}\nContexto: caso ligado à rede ${cod} (${cs.length} vítimas, ${outras + 1} instituições).` },
    { id: 'pix', grupo: 'micro', titulo: 'Alerta na hora do Pix para chaves da rede', porque: `Quem tentar pagar uma das ${nK} chaves vê um aviso e o Pix espera 30 minutos.`, quem: 'Time do motor antifraude', prazo: 'Hoje', base: 'Política antifraude interna', disponibilidade: 'roadmap', efeito: 'pix', tela: 'pix',
      passos: P([[`Importar as ${nK} chaves do feed do Lookout`, 'Motor antifraude'], ['Criar regra: chave da rede → aviso + espera de 30 min', 'Motor antifraude'], ['Validar o texto do aviso com Jurídico e UX', 'Comunicação'], ['Acompanhar falsos positivos na primeira semana', 'Painel do motor']]),
      documento_titulo: R.pix.v, documento: R.pix.x },
    { id: 'push', grupo: 'micro', titulo: `Aviso preventivo para ${R.publico.n.toLocaleString('pt-BR')} clientes no perfil-alvo`, porque: `${R.publico.desc}. Mensagem curta, sem link e sem pedir dados (público simulado).`, quem: 'Comunicação + Fraude', prazo: `Antes das ${R.horas[0]}h`, base: 'Política de comunicação ao cliente', disponibilidade: 'roadmap', efeito: 'push', tela: 'push',
      passos: P([['Segmentar a base pelo perfil das vítimas da rede', 'CRM'], ['Aprovar o texto com Jurídico', 'Comunicação'], [`Agendar o envio antes das ${R.horas[0]}h`, 'Push e in-app'], ['Medir quantos clientes relatam contato depois do aviso', 'Lookout']]),
      documento_titulo: R.push.t, documento: R.push.x },
    { id: 'dict', grupo: 'macro', titulo: `Marcar as ${nK} chaves da rede no DICT`, porque: 'Com a marcação, outras instituições veem o risco na consulta da chave, antes do Pix.', quem: 'Analista aprova · cliente envia', prazo: 'Hoje', base: 'Regulamento do Pix · marcação no DICT', disponibilidade: 'hoje', efeito: 'chaves', tela: null,
      passos: P([['Revisar a evidência de cada chave', 'Lookout'], ['Gerar o arquivo de marcação no formato do DICT', 'Lookout'], ['Enviar pelo canal DICT do cliente', 'DICT · canal do cliente'], ['Guardar o protocolo de cada marcação', 'Lookout']]),
      documento_titulo: `Marcações · rede ${cod}`, documento: indic.filter((i) => i.tipo === 'chave').map((i) => `${mascChave(i.valor).padEnd(28)}${nc(cs.filter((c) => c.chave === i.valor).length)}`).join('\n') },
    { id: 'rc6', grupo: 'macro', titulo: `Compartilhar indícios com as ${outras} instituições afetadas`, porque: 'Números, chaves e roteiro, sem dados das vítimas do cliente. Cada instituição liga os próprios casos.', quem: `Fraude do ${cn}`, prazo: 'Até 24h', base: 'Resolução Conjunta nº 6/2023', disponibilidade: 'hoje', efeito: 'inst', tela: null,
      passos: P([['Montar o pacote: números, chaves e roteiro', 'Lookout'], ['Retirar dados pessoais das vítimas', 'Lookout'], ['Enviar pela solução de compartilhamento da RC6', 'Plataforma RC6'], ['Registrar o retorno de cada instituição', 'Lookout']]),
      documento_titulo: 'Pacote de indícios', documento: `Rede ${cod} · ${R.titulo}\nNúmeros (${nT}):\n${indic.filter((i) => i.tipo === 'tel').map((i) => '  ' + mascFone(i.valor)).join('\n')}\nChaves: ${nK}\nRoteiro: ${R.roteiro}\nSem dados pessoais de vítimas.` },
    { id: 'coaf', grupo: 'macro', titulo: `Comunicar as ${contas.length} contas laranja ao COAF`, porque: `Contas de clientes do ${cn} movimentaram dinheiro de golpe. A comunicação é obrigação de PLD.`, quem: 'Diretoria de PLD', prazo: 'Conforme política de PLD', base: 'Lei 9.613/1998 · Circular BCB 3.978/2020', disponibilidade: 'hoje', efeito: 'coaf', tela: null,
      passos: P([['PLD analisa as contas e os titulares', 'Sistema de PLD'], ['Redigir a comunicação com os indícios', 'Sistema de PLD'], ['Registrar no Siscoaf', 'Siscoaf'], ['Não avisar os titulares (sigilo)', 'PLD']]),
      documento_titulo: 'Rascunho da comunicação', documento: `Operações atípicas em ${contas.length} contas PF (Ag 0001 ${cl}).\nRecebimento de ${lar.length} Pix de vítimas de ${R.nome.toLowerCase()}, total ${brl(soma(lar))},\ncom repasse imediato. Contas ligadas à rede ${cod}.` },
    { id: 'policia', grupo: 'macro', titulo: 'Levar a rede à polícia e ao Ministério Público', porque: `Sozinho, cada caso é pequeno. Juntos são ${cs.length} vítimas e ${brl(soma(cs))}.`, quem: `Jurídico do ${cn}`, prazo: 'Esta semana', base: 'Notícia-crime · quebra de sigilo só por ordem judicial', disponibilidade: 'roadmap', efeito: 'policia', tela: null,
      passos: P([['Orientar as vítimas a registrar boletim de ocorrência', 'Atendimento'], ['Consolidar o relatório da rede', 'Lookout'], ['Enviar à delegacia de crimes cibernéticos', 'Jurídico'], ['Responder ofícios e ordens judiciais', 'Jurídico']]),
      documento_titulo: 'Relatório da rede', documento: `Rede ${cod}: ${cs.length} vítimas em ${DIAS} dias, ${outras + 1} instituições, ${brl(soma(cs))}.\nPadrão: ${R.roteiro}\nIndicadores: ${nT} números, ${nK} chaves, ${contas.length} contas no ${cn}.` },
    { id: 'tels', grupo: 'macro', titulo: `Pedir às operadoras a derrubada de ${nT} números`, porque: 'O número é o que a quadrilha mais repete. Derrubá-lo corta o contato com as próximas vítimas.', quem: 'Fraude + operadoras', prazo: 'Roadmap', base: 'Acordo de cooperação com operadoras', disponibilidade: 'roadmap', efeito: 'tels', tela: null,
      passos: P([['Gerar a lista de números com a evidência', 'Lookout'], ['Enviar pelo canal de cooperação', 'Parceria'], ['Acompanhar o retorno de cada número', 'Lookout']]),
      documento_titulo: 'Lista de números', documento: indic.filter((i) => i.tipo === 'tel').map((i) => mascFone(i.valor) + '  · ' + nc(cs.filter((c) => c.telefone === i.valor).length)).join('\n') },
  ]
  return modelos.map((m) => ({ ...m, executada_em: db.exec[cod][m.id]?.em ?? null }))
}

export function executar(cod: string, acao: AcaoId, analista: string) {
  const ja = db.exec[cod][acao]
  if (ja) return { id: ja.id, rede: cod, acao_id: acao, analista: ja.analista, executada_em: ja.em } // idempotente
  const e = { id: uid(), analista, em: new Date().toISOString() }
  db.exec[cod][acao] = e
  return { id: e.id, rede: cod, acao_id: acao, analista, executada_em: e.em }
}

export type { Efeito }
