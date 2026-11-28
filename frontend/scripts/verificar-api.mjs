#!/usr/bin/env node
/* Confere o back real contra o contrato do front (src/types/contrato.ts) e as regras da ESPECIFICACAO.
   Uso:  node scripts/verificar-api.mjs [--url http://localhost:8000] [--grupos casos,redes,acoes] [--reset]
   Grupos (rodam na ordem):
     casos  → /health, POST /casos (Maria), GET /casos, GET /casos/{id}, 404 de outra instituição, grafo  (T1, T2, T8)
     redes  → GET /redes, GET /redes/LK-07: níveis, privacidade, indicadores mascarados               (T9)
     acoes  → GET /redes/LK-07/acoes, 422 com passos incompletos, execução idempotente                (T10)
   --reset chama POST /demo/reset antes (equivale a reset_demo.py). Sai com código 1 se algo falhar. */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const arg = (n, padrao) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : padrao }
const URL = (arg('--url', process.env.VITE_API_URL ?? 'http://localhost:8000')).replace(/\/$/, '')
const GRUPOS = arg('--grupos', 'casos,redes,acoes').split(',').map((s) => s.trim())
const CLIENTE = process.env.VITE_CLIENTE_ID ?? 'citibank'
const q = `cliente_id=${CLIENTE}`
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DEMO = JSON.parse(readFileSync(join(RAIZ, 'dados', 'relatos_demo.json'), 'utf8'))

let falhas = 0, oks = 0
const ok = (cond, msg, extra) => {
  if (cond) { oks++; console.log('  ✓ ' + msg) } else { falhas++; console.log('  ✗ ' + msg + (extra ? `\n      ${String(extra).slice(0, 300)}` : '')) }
  return cond
}
async function chamar(metodo, caminho, corpo) {
  const t0 = Date.now()
  try {
    const r = await fetch(URL + caminho, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
    let json = null
    try { json = await r.json() } catch { /* sem corpo */ }
    return { status: r.status, json, ms: Date.now() - t0 }
  } catch (e) {
    return { status: 0, json: null, ms: Date.now() - t0, erro: e.message }
  }
}
const tem = (o, campos) => campos.filter((c) => !(o && c in o))
const MASCARA = /\*{3,}/ // rótulo e indicador mascarado sempre têm ****
const TEL_ABERTO = /\+?55\s?\d{2}\s?9?\d{4}-?\d{4}/

/** Procura dado sensível de outra instituição em qualquer lugar do JSON (regra 3). */
function vazamentos(obj, caminho = '$') {
  const achados = []
  const anda = (o, p) => {
    if (Array.isArray(o)) return o.forEach((x, i) => anda(x, `${p}[${i}]`))
    if (!o || typeof o !== 'object') return
    const alheio = o.outro_cliente === true || o.proprio === false
    if (alheio) for (const k of ['relato', 'valor', 'idade_vitima', 'nome_vitima']) if (o[k] != null && o[k] !== '') achados.push(`${p}.${k}`)
    Object.entries(o).forEach(([k, v]) => anda(v, `${p}.${k}`))
  }
  anda(obj, caminho)
  return achados
}

const ctx = {}

async function grupoCasos() {
  console.log('\n[casos]')
  const h = await chamar('GET', '/health')
  if (!ok(h.status === 200 && h.json?.ok === true, `/health responde ok`, h.erro ?? JSON.stringify(h.json))) return false

  const curto = await chamar('POST', '/casos', { cliente_id: CLIENTE, relato: 'curto' })
  ok(curto.status === 422 && typeof curto.json?.detail === 'string', `relato curto → 422 com detail amigável (veio ${curto.status})`, JSON.stringify(curto.json))

  const maria = DEMO.find((d) => d.id === 'maria')
  const r = await chamar('POST', '/casos', { cliente_id: CLIENTE, relato: maria.relato, nome_vitima: maria.nome_vitima, idade_vitima: maria.idade_vitima, canal_entrada: maria.canal_entrada })
  if (!ok(r.status === 201, `POST /casos (Maria) → 201 (veio ${r.status}, ${r.ms} ms)`, JSON.stringify(r.json))) return false
  ok(r.ms < 15000, `Maria em menos de 15 s (T7): ${r.ms} ms`)
  const d = r.json
  ctx.maria = d
  ok(!tem(d, ['caso_id', 'caso_id_curto', 'cliente_id', 'criado_em', 'relato', 'nome_vitima', 'idade_vitima', 'canal_entrada', 'registro', 'ligacoes', 'rede']).length, 'CasoDetalhe com todos os campos do contrato', tem(d, ['caso_id', 'caso_id_curto', 'cliente_id', 'criado_em', 'relato', 'nome_vitima', 'idade_vitima', 'canal_entrada', 'registro', 'ligacoes', 'rede']).join(', '))
  const e = maria.esperado.registro
  ok(d.registro?.contato?.telefone === e.contato.telefone, `telefone ${e.contato.telefone} (veio ${d.registro?.contato?.telefone})`)
  ok(d.registro?.contato?.tipologia === e.contato.tipologia, `tipologia ${e.contato.tipologia} (veio ${d.registro?.contato?.tipologia})`)
  ok(d.registro?.dinheiro?.valor === e.dinheiro.valor, `valor ${e.dinheiro.valor} (veio ${d.registro?.dinheiro?.valor})`)
  ok(d.rede === 'LK-07', `rede = LK-07 (veio ${d.rede})`)
  ok(Array.isArray(d.ligacoes) && d.ligacoes.some((l) => l.motivo === 'telefone'), 'ligada pelo telefone a casos da base')
  ok(d.ligacoes?.every((l) => !l.outro_cliente || l.indicador_mascarado == null || MASCARA.test(l.indicador_mascarado)), 'indicadores de outras instituições mascarados')
  const vz = vazamentos(d)
  ok(!vz.length, 'nenhum relato/valor/idade/nome de outra instituição (T2)', vz.join(', '))
  const pares = new Map()
  d.ligacoes?.forEach((l) => pares.set(l.caso_id, [...(pares.get(l.caso_id) ?? []), l.motivo]))
  ok([...pares.values()].every((ms) => !(ms.includes('roteiro') && ms.length > 1)), 'roteiro não repete ligação exata (7.2.5)')

  const lista = await chamar('GET', `/casos?${q}`)
  ok(lista.status === 200 && Array.isArray(lista.json), `GET /casos → lista (veio ${lista.status})`)
  if (Array.isArray(lista.json)) {
    ok(lista.json.some((i) => i.caso_id === d.caso_id), 'a lista inclui o caso da Maria')
    const ord = lista.json.map((i) => i.criado_em)
    ok(ord.every((x, i) => i === 0 || ord[i - 1] >= x), 'lista do mais recente para o mais antigo')
    ok(lista.json.every((i) => !tem(i, ['caso_id', 'caso_id_curto', 'nome_vitima', 'canal_entrada', 'criado_em', 'tipologia', 'valor', 'n_ligacoes', 'rede']).length), 'ItemCaixa com todos os campos')
  }

  const um = await chamar('GET', `/casos/${d.caso_id}?${q}`)
  ok(um.status === 200 && um.json?.caso_id === d.caso_id, `GET /casos/{id} do próprio cliente → 200 (veio ${um.status})`)
  const alheio = d.ligacoes?.find((l) => l.outro_cliente)
  if (alheio) {
    const x = await chamar('GET', `/casos/${alheio.caso_id}?${q}`)
    ok(x.status === 404, `GET /casos/{id} de outra instituição → 404 (T8, veio ${x.status})`)
  } else ok(false, 'havia caso de outra instituição ligado para testar o 404 (T8)')

  const g = await chamar('GET', `/casos/${d.caso_id}/grafo?${q}`)
  ok(g.status === 200 && Array.isArray(g.json?.nodes) && Array.isArray(g.json?.edges), `GET /casos/{id}/grafo → {nodes, edges} (veio ${g.status})`)
  if (g.json?.nodes) {
    const ids = new Set(g.json.nodes.map((n) => n.id))
    ok(ids.has(d.caso_id), 'o grafo contém o próprio caso')
    ok(g.json.edges.every((e) => ids.has(e.source) && ids.has(e.target)), 'toda aresta liga nós que existem')
    ok(g.json.nodes.every((n) => ['caso', 'telefone', 'chave_pix'].includes(n.type)), 'tipos de nó: caso | telefone | chave_pix')
    ok(g.json.nodes.filter((n) => n.type !== 'caso').every((n) => !TEL_ABERTO.test(n.label) || MASCARA.test(n.label)), 'rótulos de indicador mascarados')
    ok(!vazamentos(g.json).length, 'grafo sem dado sensível de outra instituição')
  }
  return true
}

async function grupoRedes() {
  console.log('\n[redes]')
  const l = await chamar('GET', `/redes?${q}`)
  ok(l.status === 200 && Array.isArray(l.json), `GET /redes → lista (veio ${l.status})`)
  if (Array.isArray(l.json)) {
    ok(['LK-07', 'LK-11', 'LK-19', 'LK-15'].every((c) => l.json.some((r) => r.codigo === c)), 'as 4 redes da base aparecem')
    ok(l.json.every((r) => ['crescendo', 'ativa', 'em contenção', 'contida'].includes(r.status)), 'status válido em todas')
  }
  const r = await chamar('GET', `/redes/LK-07?${q}`)
  if (!ok(r.status === 200, `GET /redes/LK-07 → 200 (veio ${r.status})`, JSON.stringify(r.json))) return false
  const R = r.json
  ctx.rede = R
  ok(!tem(R, ['codigo', 'nome', 'titulo', 'status', 'caso_raiz', 'roteiro', 'casos', 'indicadores', 'roteiros']).length, 'Rede com todos os campos do contrato')
  const ids = new Set(R.casos.map((c) => c.id))
  ok(ids.has(R.caso_raiz), 'caso_raiz está entre os casos')
  ok(R.casos.every((c) => [1, 2, 3, 4].includes(c.nivel)), 'todo caso tem nível 1–4')
  ok([1, 2, 3, 4].every((n) => R.casos.some((c) => c.nivel === n)), 'as 4 camadas têm casos (T9)')
  ok(R.casos.filter((c) => c.nivel === 1).length === 1, 'exatamente 1 caso no nível 1')
  ok(R.casos.every((c) => Number.isInteger(c.dia) && c.dia >= 0 && c.dia <= 18), 'dia entre 0 e 18')
  ok(!vazamentos(R).length, 'casos de outra instituição sem valor/nome/idade', vazamentos(R).join(', '))
  const inds = new Set(R.indicadores.map((i) => i.id))
  ok(R.indicadores.every((i) => /^[tk]:/.test(i.id)), 'ids de indicador no formato "t:…" / "k:…"')
  ok(R.casos.some((c) => inds.has(c.telefone_id) || inds.has(c.chave_id)), 'casos apontam para indicadores da lista')
  ok(R.indicadores.every((i) => MASCARA.test(i.rotulo)), 'rótulos de indicador mascarados')
  ok(R.indicadores.filter((i) => i.conta_propria).length >= 1, 'há conta laranja no próprio cliente (pontos vermelhos)')
  ok(R.roteiros.every((x) => ids.has(x.a) && ids.has(x.b) && x.score >= 0.8), 'ligações por roteiro entre casos da rede e ≥ 0,80')
  if (ctx.maria) ok(ids.has(ctx.maria.caso_id), 'o caso da Maria entrou na LK-07')
  return true
}

async function grupoAcoes() {
  console.log('\n[acoes]')
  const r = await chamar('GET', `/redes/LK-07/acoes?${q}`)
  if (!ok(r.status === 200 && Array.isArray(r.json), `GET /redes/LK-07/acoes → lista (veio ${r.status})`)) return false
  const A = r.json
  const IDS = ['bloqueio', 'med', 'pix', 'push', 'dict', 'rc6', 'coaf', 'policia', 'tels']
  ok(A.length === 9 && IDS.every((id) => A.some((a) => a.id === id)), 'as 9 ações da spec')
  ok(A.every((a) => !tem(a, ['id', 'grupo', 'titulo', 'porque', 'quem', 'prazo', 'base', 'disponibilidade', 'passos', 'documento_titulo', 'documento', 'tela', 'efeito', 'executada_em']).length), 'Acao com todos os campos do contrato')
  ok(A.every((a) => a.passos.length >= 3 && a.passos.every((p) => p.texto && p.sistema)), '3+ passos com sistema em cada ação')
  ok(A.filter((a) => a.tela).every((a) => a.documento_titulo && a.documento), 'ações com tela trazem título e texto do aviso')
  const b = A.find((a) => a.id === 'bloqueio')
  const corpo = (passos) => ({ cliente_id: CLIENTE, rede: 'LK-07', analista: 'Ana Ribeiro', passos })
  const inc = await chamar('POST', '/acoes/bloqueio/execucoes', corpo(b.passos.map((_, i) => i === 0)))
  ok(inc.status === 422, `passos incompletos → 422 (veio ${inc.status})`)
  const e1 = await chamar('POST', '/acoes/bloqueio/execucoes', corpo(b.passos.map(() => true)))
  ok(e1.status === 201 && e1.json?.acao_id === 'bloqueio', `execução → 201 (veio ${e1.status})`, JSON.stringify(e1.json))
  const e2 = await chamar('POST', '/acoes/bloqueio/execucoes', corpo(b.passos.map(() => true)))
  ok([200, 201].includes(e2.status) && e2.json?.id === e1.json?.id, 'repetir não duplica (mesmo id)')
  const depois = await chamar('GET', `/redes/LK-07/acoes?${q}`)
  ok(!!depois.json?.find((a) => a.id === 'bloqueio')?.executada_em, 'bloqueio aparece com executada_em')
  const rede = await chamar('GET', `/redes/LK-07?${q}`)
  ok(rede.json?.indicadores?.filter((i) => i.conta_propria).every((i) => i.contido), 'contas laranja ficam contidas no mapa (T10)')
  return true
}

console.log(`Verificando ${URL} · cliente ${CLIENTE} · grupos ${GRUPOS.join(', ')}`)
if (process.argv.includes('--reset')) {
  const r = await chamar('POST', '/demo/reset')
  ok(r.status === 200, `POST /demo/reset → 200 (veio ${r.status})`)
}
const ordem = { casos: grupoCasos, redes: grupoRedes, acoes: grupoAcoes }
for (const g of GRUPOS) {
  if (!ordem[g]) { console.log(`\n[${g}] grupo desconhecido`); falhas++; continue }
  await ordem[g]()
}
console.log(`\n${oks} ok · ${falhas} falha(s)`)
process.exit(falhas ? 1 : 0)
