/* Gera dados/redes.json e dados/relatos_demo.json a partir do motor do mock (src/api/mock/motor.ts).
   Assim o banco (carregado por dados/carregar.py) e o modo mock do front têm exatamente as mesmas redes.
   Uso: cd frontend && npm run exportar-dados

   Datas são RELATIVAS (dias_atras + hora + minuto): carregar.py monta criado_em no dia em que rodar,
   para a LK-07 continuar "crescendo" no dia da demo. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AVULSOS, db, REDES, REG_DEMO, ROT_DEMO, semear, type CasoDb } from '../src/api/mock/motor'
import { RELATOS_DEMO } from '../src/dados/relatosDemo'
import { CLIENTE, DIAS } from '../src/lib/formatos'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SAIDA = join(RAIZ, 'dados')

semear()

// ids do motor viram referências estáveis e legíveis ("LK-07#03"); o banco gera os uuids na carga
const refs = new Map<string, string>()
const porRede: Record<string, number> = {}
db.casos.forEach((c) => {
  const grupo = c.rede ?? 'AVULSO'
  porRede[grupo] = (porRede[grupo] ?? 0) + 1
  refs.set(c.id, `${grupo}#${String(porRede[grupo]).padStart(2, '0')}`)
})

const local = (iso: string) => new Date(iso)
const caso = (c: CasoDb) => {
  const d = local(c.criado_em)
  const R = REDES.find((r) => r.codigo === c.rede)
  const roteiro = R?.roteiro ?? ''
  return {
    ref: refs.get(c.id),
    cliente_id: c.cliente_id,
    rede: c.rede,
    dias_atras: DIAS - 1 - c.d,
    hora: d.getHours(),
    minuto: d.getMinutes(),
    nome_vitima: c.nome,
    idade_vitima: c.idade,
    canal_entrada: c.canalEntrada ?? null,
    relato: c.relato,
    roteiro_resumo: roteiro,
    // registro já pronto: a carga NÃO chama o Gemini (ESPECIFICACAO §10.1). data_hora = criado_em na carga.
    registro: {
      contato: { telefone: c.telefone, telefone_bruto: null, canal: c.rede ? 'ligacao' : 'outro', tipologia: c.tipologia, se_apresentou_como: null, roteiro_resumo: roteiro },
      dinheiro: { chave_pix: c.chave, tipo_chave: c.tipo_chave, banco_destino: null, nome_recebedor: null, valor: c.valor, data_hora: null },
      confianca: { telefone: 0.9, canal: 0.9, tipologia: 0.9, chave_pix: 0.9, valor: 0.9, data_hora: 0.8 },
    },
  }
}

const redes = {
  _leia_me: [
    'Gerado por frontend/scripts/exportar-dados.ts a partir do mock do front. Não edite à mão: rode o script de novo.',
    'Datas relativas: criado_em = hoje - dias_atras, às hora:minuto (America/Fortaleza).',
    'ligacoes_roteiro são as ligações por roteiro da base (as exatas saem dos indicadores em comum).',
    'Todos os casos de uma rede têm o mesmo roteiro_resumo; se os embeddings forem calculados na carga, não crie ligações por roteiro entre eles além das listadas.',
    'execucoes_iniciais deixam a LK-19 "em contenção" e a LK-15 "contida" no início da demo.',
  ],
  cliente: CLIENTE,
  dias: DIAS,
  redes: REDES.map((R) => ({
    codigo: R.codigo, nome: R.nome, titulo: R.titulo, tipologia: R.tipologia, roteiro: R.roteiro, telefone_atual: R.telAtual,
    // insumos dos templates de ações (backend/app/acoes.py)
    horas: R.horas, publico: R.publico, push: { titulo: R.push.t, texto: R.push.x }, pix: { valor: R.pix.v, texto: R.pix.x },
  })),
  casos: db.casos.map(caso),
  ligacoes_roteiro: db.rot.map((r) => ({ a: refs.get(r.a), b: refs.get(r.b), score: r.score })),
  execucoes_iniciais: Object.entries(db.exec).flatMap(([rede, ex]) =>
    Object.entries(ex).map(([acao_id, e]) => ({ rede, acao_id, analista: e!.analista, hora: local(e!.em).getHours(), minuto: local(e!.em).getMinutes() }))),
}

const relatosDemo = RELATOS_DEMO.map((r) => {
  const esperado = REG_DEMO[r.id]()
  esperado.dinheiro.data_hora = null // depende do dia; avaliar.py compara só os outros campos
  const rot = ROT_DEMO[r.id]
  return {
    id: r.id, cliente_id: CLIENTE.id, nome_vitima: r.nome, idade_vitima: r.idade, canal_entrada: r.canal, relato: r.relato,
    esperado: {
      registro: esperado,
      rede: 'LK-07',
      ligacao: rot ? 'só roteiro (similaridade ≥ 0,80 com maria, joao e os 2 casos mais recentes da LK-07)' : 'telefone +5583998120050 (casos recentes da LK-07)',
      ...(rot ? { similaridade_minima: Object.fromEntries(Object.entries(rot.sim)) } : {}),
    },
  }
})

mkdirSync(SAIDA, { recursive: true })
writeFileSync(join(SAIDA, 'redes.json'), JSON.stringify(redes, null, 2) + '\n')
writeFileSync(join(SAIDA, 'relatos_demo.json'), JSON.stringify(relatosDemo, null, 2) + '\n')

const n = (cod: string | null) => db.casos.filter((c) => c.rede === cod).length
console.log(`dados/redes.json: ${db.casos.length} casos (${REDES.map((r) => `${r.codigo} ${n(r.codigo)}`).join(', ')}, avulsos ${n(null)}), ${db.rot.length} ligações por roteiro, ${redes.execucoes_iniciais.length} execuções iniciais`)
console.log(`dados/relatos_demo.json: ${relatosDemo.length} relatos (${relatosDemo.map((r) => r.id).join(', ')})`)
void AVULSOS
