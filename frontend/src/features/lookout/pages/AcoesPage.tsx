/* Ações (ESPECIFICACAO §9.1 e §7.4): ListaAcoes | RoteiroAcao | Contencao.
   O Lookout não executa nada: "Registrar execução" só grava o registro (POST /acoes/{id}/execucoes). */
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, ErroApi } from '../../../api'
import type { Acao, AcaoId } from '../../../types/contrato'
import { ANALISTA, CLIENTE, hora } from '../../../lib/formatos'
import { useLookout } from '../store'
import { useTopo } from '../AppShell'
import { Celular, useAcoes, useRede } from '../components/comum'

type Est = [string, string, string]
const estado = (a: Acao, marc: boolean[]): Est =>
  a.executada_em ? ['executada', 'var(--ok)', 'var(--okInk)']
    : marc.some(Boolean) ? ['em execução', 'var(--blue)', 'var(--blueInk)']
      : a.disponibilidade === 'roadmap' ? ['roadmap', 'var(--grey)', 'var(--mut)']
        : ['preparada', 'var(--amber)', 'var(--amberInk)']

export function AcoesPage() {
  const { codigo = 'LK-07' } = useParams()
  const [busca] = useSearchParams()
  const nav = useNavigate()
  const setTopo = useTopo()
  const { marcados, marcar, aposExecucao, avisar, setRedeAtual } = useLookout()
  const { dado: acoes, erro } = useAcoes(codigo)
  const { dado: rede } = useRede(codigo)
  const [grupo, setGrupo] = useState<'micro' | 'macro'>('micro')
  const [ativa, setAtiva] = useState<AcaoId | null>((busca.get('acao') as AcaoId) || null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => { setRedeAtual(codigo) }, [codigo, setRedeAtual])
  useEffect(() => {
    const pedida = busca.get('acao') as AcaoId | null
    if (pedida) { setAtiva(pedida); setGrupo('micro') }
  }, [codigo]) // eslint-disable-line react-hooks/exhaustive-deps

  // ação aberta: a pedida, ou a primeira pendente do grupo, ou a primeira do grupo
  const doGrupo = acoes?.filter((a) => a.grupo === grupo) ?? []
  const a = acoes?.find((x) => x.id === ativa && x.grupo === grupo) ?? doGrupo.find((x) => !x.executada_em) ?? doGrupo[0]
  const chave = a ? `${codigo}:${a.id}` : ''
  const marc = a ? marcados[chave] ?? a.passos.map(() => false) : []
  const nExec = acoes?.filter((x) => x.executada_em).length ?? 0

  useEffect(() => {
    setTopo({
      trilha: <><span>Ações</span><span>›</span><span>{codigo}</span><span>›</span><b>{a?.titulo ?? ''}</b></>,
      direita: <div className="seg"><button onClick={() => nav(`/app/rede/${codigo}`)}>Mapa 3D</button><button className="on">Ações · {nExec} de {acoes?.length ?? 9}</button></div>,
    })
  }, [codigo, a?.titulo, nExec, acoes?.length, setTopo, nav])

  if (erro) return <section className="view"><div className="vazio"><b>Não foi possível abrir as ações da rede {codigo}</b>{erro}</div></section>
  if (!acoes || !a) return <section className="view"><div className="vazio"><span className="spin" />Carregando as ações…</div></section>

  const [st, cor, ink] = estado(a, marc)
  const tudo = marc.length === a.passos.length && marc.every(Boolean)
  const registrar = async () => {
    setEnviando(true)
    try {
      await api.executarAcao(a.id, { cliente_id: CLIENTE.id, rede: codigo, analista: ANALISTA, passos: marc })
      await aposExecucao()
      avisar('Execução registrada · o mapa da rede foi atualizado')
    } catch (e) {
      avisar(e instanceof ErroApi ? e.message : 'Não foi possível registrar. Tente de novo.', true)
    } finally {
      setEnviando(false)
    }
  }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(a.documento ?? ''); avisar('Documento copiado') } catch { avisar('Não foi possível copiar', true) }
  }

  // contenção (6 frentes)
  const ef = new Set(acoes.filter((x) => x.executada_em).map((x) => x.efeito))
  const ind = rede?.indicadores ?? []
  const nC = ind.filter((i) => i.conta_propria).length, nK = ind.filter((i) => i.tipo === 'chave_pix').length, nT = ind.filter((i) => i.tipo === 'telefone').length
  const nOut = acoes.find((x) => x.id === 'rc6')?.titulo.match(/(\d+) institui/)?.[1]
  const out = nOut ? +nOut : 4
  const frentes: [string, number, number][] = [
    ['Contas laranja bloqueadas', ef.has('contas') ? nC : 0, nC],
    ['Chaves marcadas no DICT', ef.has('chaves') ? nK : 0, nK],
    ['Instituições avisadas (RC6)', ef.has('inst') ? out : 0, out],
    ['Autoridades acionadas', (ef.has('coaf') ? 1 : 0) + (ef.has('policia') ? 1 : 0), 2],
    ['Números derrubados', ef.has('tels') ? nT : 0, nT],
    ['Clientes protegidos', (ef.has('pix') ? 1 : 0) + (ef.has('push') ? 1 : 0), 2],
  ]
  const registro = acoes.filter((x) => x.executada_em).sort((x, y) => y.executada_em!.localeCompare(x.executada_em!))

  return (
    <section className="view v-acoes">
      <div className="list">
        <div className="lh"><b>Ações · {codigo}</b></div>
        <div className="seg" role="tablist" style={{ margin: '0 16px 8px' }}>
          {(['micro', 'macro'] as const).map((g) => (
            <button key={g} role="tab" aria-selected={grupo === g} className={grupo === g ? 'on' : ''} onClick={() => { setGrupo(g); setAtiva(null) }}>
              {g === 'micro' ? 'Proteger agora' : 'Desmontar a rede'} · {acoes.filter((x) => x.grupo === g && x.executada_em).length}/{acoes.filter((x) => x.grupo === g).length}
            </button>
          ))}
        </div>
        <div className="ql">
          {doGrupo.map((x) => {
            const [s, c, k] = estado(x, marcados[`${codigo}:${x.id}`] ?? [])
            return (
              <button key={x.id} className={`qi ${x.id === a.id ? 'on' : ''}`} aria-current={x.id === a.id || undefined} onClick={() => setAtiva(x.id)}>
                <div className="q1"><b style={{ fontSize: 13.5 }}>{x.titulo}</b></div>
                <div className="q2"><span>{x.quem}</span><span className="st" style={{ color: k }}><span className="dot" style={{ background: c }} />{s}</span></div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="doc">
        <div className="st" style={{ color: ink }}>
          <span className="dot" style={{ background: cor }} />{st}
          <span style={{ color: 'var(--mut2)', fontWeight: 400 }}>· preparado pelo Lookout · {marc.filter(Boolean).length} de {a.passos.length} passos · {a.disponibilidade === 'hoje' ? 'dá para fazer hoje' : 'roadmap'}</span>
        </div>
        <h1>{a.titulo}</h1>
        <p className="why">{a.porque}</p>
        <div className="meta">
          <div><span className="lbl">Quem executa</span><b>{a.quem}</b></div>
          <div><span className="lbl">Prazo</span><b>{a.prazo}</b></div>
          <div><span className="lbl">Base</span><b>{a.base}</b></div>
        </div>
        <p className="sec">Como executar</p>
        {a.passos.map((p, i) => (
          <label key={i} className={`ps ${marc[i] ? 'ok' : ''}`}>
            <input type="checkbox" checked={!!marc[i]} disabled={!!a.executada_em} onChange={(e) => marcar(chave, i, e.target.checked, a.passos.length)} />
            <div><div className="pt">{p.texto}</div><div className="lbl">{p.sistema}{marc[i] && !a.executada_em ? ' · marcado agora' : ''}</div></div>
          </label>
        ))}
        {a.tela ? (
          <><p className="sec" style={{ marginTop: 20 }}>O que o cliente vê</p><Celular acao={a} cliente={CLIENTE.nome} /></>
        ) : (
          <div className="dp">
            <div className="dph"><span>{a.documento_titulo} · rascunho</span><button className="b" style={{ height: 28 }} onClick={copiar}>Copiar</button></div>
            <pre>{a.documento}</pre>
          </div>
        )}
        <div className="ft">
          <span className="lbl">O Lookout não executa nada sozinho. Cada passo é feito no sistema do {CLIENTE.nome} e entra no registro.</span>
          {a.executada_em ? (
            <span className="st" style={{ color: 'var(--okInk)' }}><span className="dot" style={{ background: 'var(--ok)' }} />Executada às {hora(a.executada_em)}</span>
          ) : (
            <button className="b p" style={{ height: 38 }} disabled={!tudo || enviando} onClick={registrar}>
              {enviando ? 'Registrando…' : tudo ? 'Registrar execução' : `Marque os ${a.passos.length} passos`}
            </button>
          )}
        </div>
      </div>

      <aside className="ins">
        <div><h3>Contenção da rede {codigo}</h3><div className="big">{nExec} de {acoes.length} frentes</div></div>
        <div>
          {frentes.map(([t, x, y]) => (
            <div key={t} className="fr">
              <div><span>{t}</span><span>{x} de {y}</span></div>
              <div className="tr"><i style={{ width: `${y ? (x / y) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="au">
          <h3 style={{ marginBottom: 6 }}>Registro</h3>
          {registro.length
            ? registro.map((x) => <div key={x.id}><span className="mono">{hora(x.executada_em!)}</span><span>{ANALISTA} executou: {x.titulo}</span></div>)
            : <div><span className="mono">—</span><span className="lbl">Cada execução entra aqui com nome e horário.</span></div>}
        </div>
        <div className="cta"><button className="b" onClick={() => nav(`/app/rede/${codigo}`)}>Ver a rede em 3D</button></div>
      </aside>
    </section>
  )
}
