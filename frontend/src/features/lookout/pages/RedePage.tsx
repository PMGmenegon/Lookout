/* Mapa da rede (ESPECIFICACAO §9.1 e §9.3): Camadas + MapaRede3D + LinhaDoTempo | PainelRede. */
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { Acao, Nivel, Rede } from '../../../types/contrato'
import { brl, brlK, CLIENTE, DIAS, ddmm, hora, TIPO } from '../../../lib/formatos'
import { useLookout } from '../store'
import { useTopo } from '../AppShell'
import { Status, STATUS_COR, useAcoes, useRede } from '../components/comum'
import type { Dados, Lig, Mapa3DApi, No } from '../components/MapaRede3D'
import { PALETA_GRAFO, useTema } from '../tema'

const MapaRede3D = lazy(() => import('../components/MapaRede3D'))
const CAMADAS = ['Caso de hoje', 'Mesmo número ou chave', 'Toda a cadeia', 'Mesmo roteiro (IA)']

class Protecao extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false }
  static getDerivedStateFromError() { return { erro: true } }
  render() {
    return this.state.erro
      ? <div className="empty" style={{ margin: 80 }}>Não foi possível carregar o mapa 3D. Confira a internet. A linha do tempo e o painel continuam funcionando.</div>
      : this.props.children
  }
}

/** Monta nós e ligações visíveis. Reaproveita os objetos de nó para não pularem entre atualizações. */
function montar(rede: Rede, acoes: Acao[] | null, camada: Nivel, dia: number, cache: Map<string, No>): Dados & { vis: Rede['casos'] } {
  const inst = !!acoes?.find((a) => a.id === 'rc6')?.executada_em
  const vis = rede.casos.filter((c) => c.nivel <= camada && c.dia <= dia), ids = new Set(vis.map((c) => c.id))
  const keep = (id: string, o: Omit<No, 'id'>): No => Object.assign(cache.get(id) ?? (cache.set(id, { id, k: o.k }), cache.get(id)!), o)
  const nodes: No[] = vis.map((c) => keep(c.id, { k: 'caso', c, raiz: c.id === rede.caso_raiz, own: c.proprio, ok: !c.proprio && inst }))
  const links: Lig[] = []
  rede.indicadores.forEach((i) => {
    const us = vis.filter((c) => c.telefone_id === i.id || c.chave_id === i.id)
    if (!us.length || (us.length < 2 && !us.some((c) => c.id === rede.caso_raiz))) return
    nodes.push(keep(i.id, { k: i.tipo === 'telefone' ? 'tel' : 'chave', i, ok: i.contido }))
    us.forEach((c) => links.push({ source: c.id, target: i.id, k: i.tipo === 'telefone' ? 'tel' : 'chave' }))
  })
  rede.roteiros.forEach((r) => { if (ids.has(r.a) && ids.has(r.b)) links.push({ source: r.a, target: r.b, k: 'rot', score: r.score }) })
  return { nodes, links, vis }
}

export function RedePage() {
  const { codigo = 'LK-07' } = useParams()
  const [busca, setBusca] = useSearchParams()
  const nav = useNavigate()
  const setTopo = useTopo()
  const { setRedeAtual } = useLookout()
  const { tema } = useTema()
  const { dado: rede, erro } = useRede(codigo)
  const { dado: acoes } = useAcoes(codigo)
  const [camada, setCamada] = useState<Nivel>(4)
  const [dia, setDia] = useState(DIAS - 1)
  const [sel, setSel] = useState<string | null>(null)
  const [girando, setGirando] = useState(true)
  const [tocando, setTocando] = useState(false)
  const mapa = useRef<Mapa3DApi>(null)
  const cache = useRef(new Map<string, No>())
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])

  const parar = () => { timers.current.forEach(clearTimeout); timers.current = []; setTocando(false) }
  useEffect(() => () => parar(), [])

  // troca de rede: zera tudo
  useEffect(() => {
    setRedeAtual(codigo)
    cache.current = new Map()
    parar()
    setSel(null)
    setDia(DIAS - 1)
    if (busca.get('revelar')) {
      // vindo de um caso: revela as 4 camadas em sequência (1,3 s cada)
      setCamada(1)
      ;[2, 3, 4].forEach((c, i) => timers.current.push(setTimeout(() => setCamada(c as Nivel), 1300 * (i + 1))))
      setBusca({}, { replace: true })
    } else setCamada(4)
  }, [codigo]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const n = acoes ? acoes.filter((a) => a.executada_em).length : 0
    setTopo({
      trilha: <><span>Redes</span><span>›</span><b>{codigo}{rede ? ' · ' + rede.titulo : ''}</b></>,
      direita: <div className="seg"><button className="on">Mapa 3D</button><button onClick={() => nav(`/app/acoes/${codigo}`)}>Ações · {n} de {acoes?.length ?? 9}</button></div>,
    })
  }, [codigo, rede, acoes, setTopo, nav])

  const D = useMemo(() => (rede ? montar(rede, acoes, camada, dia, cache.current) : null), [rede, acoes, camada, dia])
  const dados = useMemo<Dados>(() => (D ? { nodes: D.nodes, links: D.links } : { nodes: [], links: [] }), [D])
  const vizinhos = useMemo(() => {
    const s = new Set<string>(sel ? [sel] : [])
    if (sel) D?.links.forEach((l) => {
      const a = typeof l.source === 'string' ? l.source : l.source.id, b = typeof l.target === 'string' ? l.target : l.target.id
      if (a === sel) s.add(b)
      if (b === sel) s.add(a)
    })
    return s
  }, [sel, D])

  const selecionar = (id: string | null, voar = false) => {
    setSel(id)
    if (id && voar) mapa.current?.voarPara(id)
  }
  const reproduzir = () => {
    if (tocando) return parar()
    parar()
    setCamada(4); setSel(null); setDia(0); setTocando(true)
    for (let d = 1; d < DIAS; d++) timers.current.push(setTimeout(() => { setDia(d); if (d === DIAS - 1) setTocando(false) }, 650 * d))
  }

  if (erro) return <section className="view"><div className="vazio"><b>Não foi possível abrir a rede {codigo}</b>{erro}</div></section>
  if (!rede || !D) return <section className="view"><div className="vazio"><span className="spin" />Carregando a rede…</div></section>

  const v = D.vis, max = Math.max(1, ...[...Array(DIAS)].map((_, d) => rede.casos.filter((c) => c.dia === d).length))
  const ritmo = v.length > 1 ? Math.round(((Math.max(...v.map((c) => c.dia)) - Math.min(...v.map((c) => c.dia)) + 1) * 24) / v.length) : null
  const [cor, ink] = STATUS_COR[rede.status]
  const contas = rede.indicadores.filter((i) => i.conta_propria)
  const bloqueio = acoes?.find((a) => a.id === 'bloqueio')
  const n = sel ? D.nodes.find((x) => x.id === sel) : undefined
  const viz = n ? [...vizinhos].filter((x) => x !== n.id).map((x) => D.nodes.find((y) => y.id === x)).filter((x): x is No => !!x) : []
  const uso = (id: string) => rede.casos.filter((c) => c.telefone_id === id || c.chave_id === id)
  const nomeNo = (x: No) => x.k === 'caso' ? `${x.raiz ? 'Caso de hoje' : x.own ? x.c!.nome_vitima ?? CLIENTE.nome : 'Outra instituição'} · ${ddmm(x.c!.dia)}` : x.k === 'tel' ? 'Telefone ' + x.i!.rotulo : (x.i!.conta_propria ? 'Conta ' : 'Chave ') + x.i!.rotulo

  return (
    <section className="view v-rede">
      <div className="stage">
        <Protecao>
          <Suspense fallback={<div className="empty" style={{ margin: 80 }}><span className="spin" />Carregando o mapa 3D…</div>}>
            <MapaRede3D ref={mapa} dados={dados} sel={sel} vizinhos={vizinhos} onSelecionar={(id) => selecionar(id, !!id)} cores={PALETA_GRAFO[tema]} onParouGiro={() => { if (girando) { setGirando(false); mapa.current?.setGiro(false) } }} />
          </Suspense>
        </Protecao>
        <div className="ov layers">
          {CAMADAS.map((t, i) => (
            <button key={t} className={camada === i + 1 ? 'on' : ''} aria-pressed={camada === i + 1} onClick={() => { parar(); setCamada((i + 1) as Nivel) }}><b>{i + 1}</b>{t}</button>
          ))}
        </div>
        <div className="ov vc">
          <button aria-label="Aproximar" onClick={() => mapa.current?.zoom(0.75)}>+</button>
          <button aria-label="Afastar" onClick={() => mapa.current?.zoom(1.33)}>−</button>
          <button aria-label="Girar automaticamente" title="Girar" className={girando ? 'on' : ''} onClick={() => { mapa.current?.setGiro(!girando); setGirando(!girando) }}>⟳</button>
          <button aria-label="Centralizar" title="Centralizar" onClick={() => { setSel(null); mapa.current?.centralizar() }}>◎</button>
        </div>
        <div className="ov lg3">
          <span><i style={{ background: 'var(--amber)' }} />Caso de hoje</span><span><i style={{ background: 'var(--blue)' }} />Cliente</span><span><i style={{ background: 'var(--grey)' }} />Outra instituição</span>
          <span><i style={{ background: 'var(--amber)', borderRadius: 2 }} />Telefone</span><span><i style={{ background: 'var(--chave)', borderRadius: 2 }} />Chave Pix</span>
          <span><i style={{ background: 'var(--red)', borderRadius: 2 }} />Conta laranja no cliente</span><span><i style={{ background: 'var(--ok)', borderRadius: 2 }} />Contido</span>
        </div>
        <div className="ov hint">Arraste para girar · role para aproximar · clique num ponto</div>
        <div className="ov tline">
          <div className="h">
            <span><b>{v.length} vítimas até {ddmm(dia)}</b> · uma a cada {ritmo ?? '—'} h · clique num dia para ver a rede naquele momento</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <button className="b" style={{ height: 28 }} onClick={reproduzir}>{tocando ? '❚❚ Pausar' : '▶ Reproduzir 19 dias'}</button>
              <button className="b" style={{ height: 28 }} onClick={() => { parar(); setDia(DIAS - 1); setCamada(4); setSel(null) }}>Até hoje</button>
            </span>
          </div>
          <div className="bars">
            {[...Array(DIAS)].map((_, d) => {
              const doDia = rede.casos.filter((c) => c.dia === d && c.nivel <= camada), o = doDia.filter((c) => c.proprio).length
              return (
                <button key={d} className={d > dia ? 'off' : ''} title={`${ddmm(d)}: ${doDia.length} caso(s)`} aria-label={`Ver a rede até ${ddmm(d)}`} onClick={() => { parar(); setDia(d) }}>
                  <i style={{ height: `${((doDia.length - o) / max) * 100}%`, background: 'var(--grey)' }} />
                  <i style={{ height: `${(o / max) * 100}%`, background: 'var(--blue)' }} />
                </button>
              )
            })}
          </div>
          <div className="ax">{[0, 5, 10, 15, 18].map((d) => <span key={d}>{ddmm(d)}</span>)}</div>
        </div>
      </div>

      <aside className="ins">
        <div><h3>Rede</h3><div className="big">{rede.codigo} · {rede.nome}</div><Status cor={cor} ink={ink}>{rede.status}</Status></div>
        <div className="dl">
          <div><b>{v.length}</b><span>vítimas visíveis</span></div>
          <div><b>{brlK(v.reduce((s, c) => s + (c.valor ?? 0), 0))}</b><span>perdidos no {CLIENTE.nome}</span></div>
          {/* CasoRede não traz a instituição (privacidade), então contamos casos, não instituições */}
          <div><b>{v.filter((c) => c.proprio).length}</b><span>no {CLIENTE.nome}</span></div>
          <div><b>{v.filter((c) => !c.proprio).length}</b><span>em outras instituições</span></div>
          <div><b>{new Set(v.map((c) => c.telefone_id)).size}</b><span>números</span></div>
          <div><b>{new Set(v.map((c) => c.chave_id)).size}</b><span>chaves</span></div>
        </div>
        {contas.length > 0 && !contas.every((i) => i.contido) && <div className="warn">{contas.length} contas que recebem dinheiro desta rede são do {CLIENTE.nome}. Clique nos pontos vermelhos.</div>}
        {n ? (
          <>
            {n.k === 'caso' ? (
              <div className="det">
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}><b>{n.raiz ? 'Caso de hoje' : n.own ? n.c!.nome_vitima ?? CLIENTE.nome : 'Outra instituição'}</b><span className="mono lbl">#{n.c!.id.slice(0, 6)}</span></div>
                <div className="r"><span>Data</span><span>{ddmm(n.c!.dia)}, {hora(n.c!.criado_em)}</span></div>
                <div className="r"><span>Golpe</span><span>{TIPO[n.c!.tipologia]}</span></div>
                {n.own && <div className="r"><span>Valor</span><span>{brl(n.c!.valor) ?? '—'}</span></div>}
                {n.own && n.c!.idade_vitima && <div className="r"><span>Vítima</span><span>{n.c!.idade_vitima} anos</span></div>}
                <div className="r"><span>Camada</span><span>{CAMADAS[n.c!.nivel - 1]}</span></div>
                {!n.own && <div className="lock">Relato e dados da vítima ficam com a outra instituição. Você vê só o que liga os casos.</div>}
              </div>
            ) : (
              <div className="det">
                <div style={{ marginBottom: 4 }}><b>{n.k === 'tel' ? 'Número do golpista' : n.i!.conta_propria ? 'Conta laranja no ' + CLIENTE.nome : 'Chave recebedora'}</b></div>
                <div className="mono" style={{ marginBottom: 6 }}>{n.i!.rotulo}</div>
                <div className="r"><span>Casos</span><span>{uso(n.id).length}</span></div>
                <div className="r"><span>{n.i!.conta_propria ? 'Recebeu no ' + CLIENTE.nome : 'Valor no ' + CLIENTE.nome}</span><span>{brl(uso(n.id).reduce((s, c) => s + (c.valor ?? 0), 0))}</span></div>
                <div className="r"><span>Em uso</span><span>{ddmm(Math.min(...uso(n.id).map((c) => c.dia)))} a {ddmm(Math.max(...uso(n.id).map((c) => c.dia)))}</span></div>
                <div className="r"><span>Situação</span><span style={{ color: n.ok ? 'var(--okInk)' : undefined }}>{n.ok ? 'contido' : 'ativo'}</span></div>
                {n.i!.conta_propria && !n.ok && bloqueio && !bloqueio.executada_em && (
                  <div className="acts"><button className="b p" onClick={() => nav(`/app/acoes/${codigo}?acao=bloqueio`)}>Bloquear cautelarmente</button></div>
                )}
              </div>
            )}
            <div>
              <h3>Ligado a {viz.length}</h3>
              <div className="nb">
                {viz.map((x) => (
                  <button key={x.id} onClick={() => selecionar(x.id, true)}>
                    <span>{nomeNo(x)}</span>
                    <span>{x.k === 'caso' ? TIPO[x.c!.tipologia].toLowerCase() : x.ok ? 'contido' : ''}</span>
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="empty">Clique num ponto do mapa para ver com quem ele se liga. Os casos de outras instituições mostram só o que liga os casos.</div>
        )}
        <div className="cta"><button className="b p" onClick={() => nav(`/app/acoes/${codigo}`)}>Abrir ações da rede · {acoes ? acoes.filter((a) => a.executada_em).length : 0} de {acoes?.length ?? 9}</button></div>
      </aside>
    </section>
  )
}
