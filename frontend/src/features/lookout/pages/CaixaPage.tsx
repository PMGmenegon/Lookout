/* Caixa de entrada (ESPECIFICACAO §9.1): FilaCasos | TelaCaso (Registro / Mapa do caso) | PainelCaso. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CasoDetalhe, ItemCaixa, PrintEntrada, RegistroCaso } from '../../../types/contrato'
import { casosEmMock } from '../../../api'
import { RELATO_COM_PRINT } from '../../../dados/relatosDemo'
import { brl, CLIENTE, dataHora, fone, quando, TIPO } from '../../../lib/formatos'
import { urlDoPrint, useLookout, type Rascunho } from '../store'
import { useTopo } from '../AppShell'
import { Selo, Status, STATUS_COR } from '../components/comum'
import { LegendaCaso, MapaCaso } from '../components/MapaCaso'
import { AlertaDetalhe, ItemAlerta, useAlertas } from '../components/Alertas'

interface Linha { key: string; nome: string; criado_em: string; rascunho?: Rascunho; item?: ItemCaixa }

function ItemFila({ l, on, onClick }: { l: Linha; on: boolean; onClick: () => void }) {
  const { redes, detalhes } = useLookout()
  const it = l.item, d = it ? detalhes[it.caso_id] : undefined
  const n = d ? d.ligacoes.length : it?.n_ligacoes ?? 0
  const tip = it ? TIPO[it.tipologia] : 'Relato não estruturado'
  const val = it ? brl(it.valor) : null
  const st = !it ? <Status cor="var(--amber)" ink="var(--amberInk)">novo</Status>
    : it.rede ? <Status cor={STATUS_COR[redes.find((r) => r.codigo === it.rede)?.status ?? 'ativa'][0]}>{it.rede}</Status>
      : n ? <Status cor="var(--amber)" ink="var(--amberInk)">{n} ligados</Status>
        : <Status cor="var(--grey)" ink="var(--mut)">sem rede</Status>
  return (
    <button className={`qi ${on ? 'on' : ''}`} onClick={onClick} aria-current={on || undefined}>
      <div className="q1"><b>{l.nome}</b><span className="lbl">{quando(l.criado_em)}</span></div>
      <div className="q2"><span>{tip}{val ? ' · ' + val : ''}</span>{st}</div>
    </button>
  )
}

function Ficha({ r }: { r: RegistroCaso }) {
  const c = r.contato, d = r.dinheiro, k = r.confianca
  const campos: [string, string | null, number | undefined, boolean?][] = [
    ['Telefone do golpista', fone(c.telefone), k.telefone, true],
    ['Chave Pix', d.chave_pix, k.chave_pix, true],
    ['Valor', brl(d.valor), k.valor],
    ['Tipo de golpe', c.tipologia === 'outro' ? null : TIPO[c.tipologia], k.tipologia],
    ['Data e hora', dataHora(d.data_hora), k.data_hora],
  ]
  return (
    <div className="kv">
      {campos.map(([a, v, cf, m]) => (
        <div key={a}>
          <span className="lbl">{a}<Selo c={cf} /></span>
          <b className={`${m ? 'mono' : ''} ${v ? '' : 'vz'}`}>{v ?? 'não encontrado'}</b>
        </div>
      ))}
    </div>
  )
}

function Prints({ prints }: { prints: PrintEntrada[] }) {
  const [aberto, setAberto] = useState<number | null>(null)
  const modal = useRef<HTMLDialogElement>(null)
  const print = aberto === null ? undefined : prints[aberto]
  useEffect(() => {
    if (print && !modal.current?.open) modal.current?.showModal()
  }, [print])
  return (
    <div className="prints">
      {prints.map((p, i) => (
        <button key={i} type="button" aria-label={`Ampliar print ${i + 1}`} onClick={() => setAberto(i)}>
          <img src={urlDoPrint(p)} alt={`Print ${i + 1} enviado pela vítima`} />
        </button>
      ))}
      {print && (
        <dialog ref={modal} className="print-modal" aria-label="Print do relato"
          onClose={() => setAberto(null)}
          onCancel={(e) => { e.preventDefault(); e.currentTarget.close() }}
          onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close() }}>
          <button type="button" className="b" onClick={() => modal.current?.close()}>Fechar print</button>
          <img src={urlDoPrint(print)} alt="Print ampliado" />
        </dialog>
      )}
    </div>
  )
}

function Registro({ l, d }: { l: Linha; d?: CasoDetalhe }) {
  const { estruturar, redes, anexos } = useLookout()
  const nav = useNavigate()
  const r = l.rascunho
  if (r?.proc) return <p className="lbl" style={{ marginTop: 16 }}><span className="spin" />{r.proc === 1 ? 'Lendo o relato e montando a ficha…' : 'Procurando o mesmo golpista na base compartilhada…'}{r.lento && ' A IA está demorando, aguarde…'}</p>
  if (r) return (
    <>
      {r.relato && <div className="quote">“{r.relato}”</div>}
      {r.prints.length > 0 && <Prints key={l.key} prints={r.prints} />}
      <div className="rel">
        <div className="rf">
          <span className="err" role={r.erro ? 'alert' : undefined}>{r.erro ?? ''}</span>
          <button className="b p" onClick={() => estruturar(r.key)}>Estruturar com IA</button>
        </div>
      </div>
    </>
  )
  if (!d) return null
  const prints = anexos[d.caso_id] ?? []
  const printDemo = casosEmMock && d.relato === RELATO_COM_PRINT.relato && prints.length > 0
  const R = redes.find((x) => x.codigo === d.rede)
  const grupos = ([['telefone', 'pelo telefone'], ['chave_pix', 'pela chave Pix'], ['roteiro', 'pelo roteiro (IA)']] as const)
    .map(([motivo, texto]) => ({ n: d.ligacoes.filter((x) => x.motivo === motivo).length, texto }))
    .filter((x) => x.n)
  const resumo = grupos.map((g, i) => `${g.n} ${i === 0 ? g.n === 1 ? 'caso ' : 'casos ' : ''}${g.texto}`).join(' e ')
  return (
    <>
      {d.rede || d.ligacoes.length ? (
        <div className={`dec ${d.rede ? '' : 'neutra'}`}>
          {d.rede && <div><b>Rede {d.rede}{R ? ` · ${R.n_casos} vítimas` : ''}</b></div>}
          {resumo && <div className="lbl">Ligado a {resumo}</div>}
          {d.rede && <div className="acts">
            <button className="b p" onClick={() => nav(`/app/acoes/${d.rede}?acao=bloqueio`)}>Bloquear contas laranja</button>
            <button className="b" onClick={() => nav(`/app/acoes/${d.rede}?acao=med`)}>Abrir MED</button>
            <button className="b" onClick={() => nav(`/app/rede/${d.rede}`)}>Ver a rede</button>
          </div>}
        </div>
      ) : <p className="lbl" style={{ marginTop: 16 }}>Nenhum caso ligado ainda.</p>}
      <p className="sec" style={{ marginTop: 16 }}>Ficha estruturada</p>
      {printDemo && <p className="ts">Análise simulada do texto e do print: telefone, chave Pix, valor e horário vieram do print.</p>}
      <Ficha r={d.registro} />
      {prints.length > 0 && <Prints key={l.key} prints={prints} />}
      <details className="mais" style={{ marginTop: 16 }}>
        <summary className="sec">Relato original</summary>
        {d.relato && <div className="quote">“{d.relato}”</div>}
      </details>
    </>
  )
}

function PainelCaso({ l, d }: { l: Linha; d?: CasoDetalhe }) {
  const { grafos } = useLookout()
  const nav = useNavigate()
  if (!d) return (
    <>
      <h3>Casos ligados</h3>
      <div className="empty">{l.rascunho?.proc ? <><span className="spin" />Procurando…</> : l.rascunho ? 'Estruture o relato para buscar ligações.' : <><span className="spin" />Carregando…</>}</div>
    </>
  )
  const lig = d.ligacoes
  if (!lig.length) return <><h3>Casos ligados</h3><div className="big">Nenhum ainda</div></>
  const o = lig.filter((x) => x.outro_cliente).length
  return (
    <>
      <div><h3>Casos ligados</h3><div className="big">{lig.length}</div>{o > 0 && <span className="lbl">{o} em outras instituições</span>}</div>
      {grafos[d.caso_id] && <div className="mbox"><MapaCaso g={grafos[d.caso_id]} raiz={d.caso_id} W={300} H={170} mini /></div>}
      <div>
        {lig.slice(0, 5).map((x) => (
          <div key={`${x.caso_id}-${x.motivo}`} className="lk-lig">
            <span className="lt"><span className="mono">#{x.caso_id_curto}</span> · {x.outro_cliente ? 'Outra instituição' : x.nome_vitima ?? CLIENTE.nome}</span>
            <span className="lbl">{x.motivo === 'roteiro' ? `roteiro ${Math.round(x.score * 100)}%` : x.motivo === 'telefone' ? 'telefone' : 'chave'}</span>
          </div>
        ))}
        {lig.length > 5 && <div className="lbl" style={{ paddingTop: 8 }}>+{lig.length - 5} na rede</div>}
      </div>
      {d.rede && <div className="cta"><button className="b p" onClick={() => nav(`/app/rede/${d.rede}`)}>Abrir rede {d.rede}</button></div>}
    </>
  )
}

export function CaixaPage() {
  const { rascunhos, itens, detalhes, grafos, sel, setSel, carregarCaso, setRedeAtual } = useLookout()
  const setTopo = useTopo()
  const [filtro, setFiltro] = useState<'novos' | 'todos'>(casosEmMock ? 'novos' : 'todos')
  const [aba, setAba] = useState<'registro' | 'mapa'>('registro')
  const { alertas, setAlertas, simulando, alternarSimulacao } = useAlertas()
  const [alertaSel, setAlertaSel] = useState<string | null>(null)
  const alerta = alertas.find((x) => x.id === alertaSel)
  const novosAlertas = alertas.filter((x) => x.status === 'novo').length
  const linhas: Linha[] = [
    ...rascunhos.map((r) => ({ key: r.key, nome: r.nome, criado_em: r.criado_em, rascunho: r })),
    ...(filtro === 'todos' ? itens.map((i) => ({ key: i.caso_id, nome: i.nome_vitima ?? 'Sem identificação', criado_em: i.criado_em, item: i })) : []),
  ].sort((a, b) => b.criado_em.localeCompare(a.criado_em))
  // O selecionado pode estar fora do filtro (ex.: acabou de ser estruturado e saiu de "Novos").
  const linhaDe = (k: string | null): Linha | undefined => {
    if (!k) return undefined
    const i = itens.find((x) => x.caso_id === k)
    if (i) return { key: k, nome: i.nome_vitima ?? 'Sem identificação', criado_em: i.criado_em, item: i }
    const dt = detalhes[k]
    return dt ? { key: k, nome: dt.nome_vitima ?? 'Sem identificação', criado_em: dt.criado_em } : undefined
  }
  const l: Linha | undefined = linhas.find((x) => x.key === sel) ?? linhaDe(sel)
  const d = l && !l.rascunho ? detalhes[l.key] : undefined

  useEffect(() => { if (l?.item && !detalhes[l.key]) void carregarCaso(l.key) }, [l?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (d?.rede) setRedeAtual(d.rede) }, [d?.rede, setRedeAtual])
  useEffect(() => {
    setTopo({ trilha: <><span>Caixa de entrada</span><span>›</span><b>{alerta ? 'Detectado · ' + (alerta.cliente_nome ?? 'cliente') : l ? l.nome + (d ? ' · #' + d.caso_id_curto : '') : '—'}</b></> })
  }, [l?.nome, d?.caso_id_curto, alerta?.id, setTopo]) // eslint-disable-line react-hooks/exhaustive-deps

  const escolher = (k: string) => { setAlertaSel(null); setSel(k); setAba('registro') }
  const n = d?.ligacoes.length ?? 0
  const sub = d
    ? [d.idade_vitima ? d.idade_vitima + ' anos' : null, d.registro.dinheiro.valor ? 'Pix de ' + brl(d.registro.dinheiro.valor) : null, TIPO[d.registro.contato.tipologia]].filter(Boolean).join(' · ')
    : l?.rascunho ? `${l.rascunho.canal} · aguardando estruturação` : 'Carregando…'

  return (
    <section className="view v-inbox">
      <div className="list">
        <div className="lh"><b>Caixa de entrada</b></div>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={filtro === 'novos'} className={filtro === 'novos' ? 'on' : ''} onClick={() => setFiltro('novos')}>Novos · {rascunhos.length}</button>
          <button role="tab" aria-selected={filtro === 'todos'} className={filtro === 'todos' ? 'on' : ''} onClick={() => setFiltro('todos')}>Todos · {rascunhos.length + itens.length}</button>
        </div>
        <div className="ql">
          <div className="lh" style={{ padding: '10px 16px 4px' }}>
            <b style={{ fontSize: 13 }}>Detectados pelo Lookout{novosAlertas ? ` · ${novosAlertas}` : ''}</b>
            <button className="b" style={{ height: 26 }} onClick={alternarSimulacao}>{simulando ? '❚❚ Pausar' : '▶ Simular Pix'}</button>
          </div>
          {alertas.length
            ? alertas.map((x) => <ItemAlerta key={x.id} a={x} on={x.id === alertaSel} onClick={() => setAlertaSel(x.id)} />)
            : <div className="lbl" style={{ padding: '0 16px 10px' }}>Nenhum Pix suspeito agora.</div>}
          <div className="lh" style={{ padding: '10px 16px 4px' }}><b style={{ fontSize: 13 }}>Relatos</b></div>
          {linhas.length ? linhas.map((x) => <ItemFila key={x.key} l={x} on={x.key === sel} onClick={() => escolher(x.key)} />) : <div className="lbl" style={{ padding: 16 }}>Nenhum relato novo. Veja em Todos.</div>}
        </div>
      </div>
      <div className="ctr">
        {alerta ? (
          <AlertaDetalhe a={alerta} onDecidido={(n) => { setAlertas((xs) => xs.map((x) => (x.id === n.id ? n : x))); if (n.caso_id) { setAlertaSel(null); setSel(n.caso_id) } }} />
        ) : !l ? (
          <div className="vazio"><b>Nenhum relato selecionado</b>Escolha um relato na caixa de entrada.</div>
        ) : (
          <>
            <div className="ch">
              <div><h1>{l.nome}</h1><p>{sub}</p></div>
              {d?.rede && <span style={{ marginTop: 8 }}><Status cor="var(--red)" ink="var(--redInk)">Rede {d.rede}</Status></span>}
            </div>
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={aba === 'registro'} className={aba === 'registro' ? 'on' : ''} onClick={() => setAba('registro')}>Registro</button>
              <button role="tab" aria-selected={aba === 'mapa'} className={aba === 'mapa' ? 'on' : ''} disabled={!n} onClick={() => setAba('mapa')}>Mapa do caso</button>
            </div>
            {aba === 'mapa' && d && n ? (
              <div className="mapa2">
                {grafos[d.caso_id] ? <MapaCaso g={grafos[d.caso_id]} raiz={d.caso_id} W={760} H={440} /> : <div className="empty" style={{ margin: 20 }}><span className="spin" />Montando o mapa…</div>}
                <LegendaCaso />
              </div>
            ) : <Registro l={l} d={d} />}
          </>
        )}
      </div>
      <aside className="ins">{!alerta && l && <PainelCaso l={l} d={d} />}</aside>
    </section>
  )
}
