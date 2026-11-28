/* Caixa de entrada (ESPECIFICACAO §9.1): FilaCasos | TelaCaso (Registro / Mapa do caso) | PainelCaso. */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { CasoDetalhe, ItemCaixa, RegistroCaso } from '../../../types/contrato'
import { brl, CLIENTE, dataHora, fone, hora, MOTIVO, quando, TIPO } from '../../../lib/formatos'
import { abrirPrint, MAX_PRINTS, urlDoPrint, useLookout, type Rascunho } from '../store'
import { useTopo } from '../AppShell'
import { Evento, Selo, Status, STATUS_COR } from '../components/comum'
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
    ['Tipo de golpe', c.tipologia === 'outro' ? null : TIPO[c.tipologia], k.tipologia],
    ['Chave Pix', d.chave_pix, k.chave_pix, true],
    ['Valor', brl(d.valor), k.valor],
    ['Data e hora', dataHora(d.data_hora), k.data_hora],
  ]
  return (
    <>
      <div className="kv">
        {campos.map(([a, v, cf, m]) => (
          <div key={a}>
            <span className="lbl">{a}<Selo c={cf} /></span>
            <b className={`${m ? 'mono' : ''} ${v ? '' : 'vz'}`}>{v ?? 'não encontrado'}</b>
          </div>
        ))}
      </div>
    </>
  )
}

function Registro({ l, d }: { l: Linha; d?: CasoDetalhe }) {
  const { editarRascunho, estruturar, redes, anexos, anexarPrints, removerPrint } = useLookout()
  const nav = useNavigate()
  const r = l.rascunho
  const relato = d?.relato ?? r?.relato ?? ''
  const quote = relato.length > 220 ? relato.slice(0, 220) + '…' : relato
  const prints = d ? anexos[d.caso_id] ?? [] : r?.prints ?? []
  const nPrints = prints.length ? ` · ${prints.length} ${prints.length > 1 ? 'prints' : 'print'}` : ''
  const ev = [
    <Evento key="rec" h={hora(l.criado_em)} cor="var(--mut2)" titulo="Relato recebido" sub={`${r?.canal ?? d?.canal_entrada ?? 'Atendimento'} · ${relato.length} caracteres${nPrints}`}>
      {r && !r.proc ? (
        <div className="rel">
          <textarea aria-label="Relato da vítima" placeholder="Cole aqui o relato: texto do chat, e-mail ou transcrição de áudio" value={r.relato}
            onChange={(e) => editarRascunho(r.key, e.target.value)}
            onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') void estruturar(r.key, r.relato) }} />
          {r.prints.length > 0 && (
            <div className="prints">
              {r.prints.map((p, i) => (
                <figure key={i}>
                  <img src={urlDoPrint(p)} alt={`Print ${i + 1} anexado ao relato`} />
                  <button type="button" aria-label={`Remover print ${i + 1}`} onClick={() => removerPrint(r.key, i)}>×</button>
                </figure>
              ))}
            </div>
          )}
          <div className="rf">
            <span className="err" role={r.erro ? 'alert' : undefined}>{r.erro ?? ''}</span>
            {r.prints.length < MAX_PRINTS && (
              <label className="b anexar">
                Anexar print
                <input type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="Anexar print da conversa"
                  onChange={(e) => { void anexarPrints(r.key, [...(e.target.files ?? [])]); e.target.value = '' }} />
              </label>
            )}
            <button className="b p" onClick={() => estruturar(r.key, r.relato)}>Estruturar com IA</button>
          </div>
        </div>
      ) : (
        <>
          {quote && <div className="quote">“{quote}”</div>}
          {prints.length > 0 && (
            <div className="prints lidos">
              {prints.map((p, i) => (
                <button key={i} type="button" title="Abrir o print em outra aba" onClick={() => abrirPrint(p)}>
                  <img src={urlDoPrint(p)} alt={`Print ${i + 1} enviado pela vítima`} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </Evento>,
  ]
  if (r?.proc) {
    ev.push(<Evento key="proc" h="agora" cor="var(--amber)" titulo={<><span className="spin" />{r.proc === 1 ? 'Lendo o relato e montando a ficha…' : 'Procurando o mesmo golpista na base compartilhada…'}</>} sub={r.lento ? 'A IA está demorando, aguarde…' : undefined} />)
  }
  if (d) {
    const reg = d.registro, t = hora(d.criado_em), conf = Object.values(reg.confianca)
    const nb = conf.filter((x) => x < 0.5).length
    const ex = d.ligacoes.filter((x) => x.motivo !== 'roteiro'), ro = d.ligacoes.filter((x) => x.motivo === 'roteiro')
    ev.push(<Evento key="ficha" h={t} cor="var(--blue)" titulo="Ficha estruturada" sub={`${conf.filter((x) => x > 0).length} campos extraídos${nb ? ` · ${nb} com confiança baixa, confira com a vítima` : ''}`}><Ficha r={reg} /></Evento>)
    if (!d.ligacoes.length) {
      ev.push(<Evento key="nada" h={t} cor="var(--grey)" titulo="Nenhum caso ligado por enquanto" sub={reg.contato.telefone || reg.dinheiro.chave_pix ? 'O telefone e a chave ficam na base. O próximo relato com o mesmo contato chega ligado a este.' : 'Sem telefone nem chave no relato. Só o roteiro pode ligar este caso a outros.'} />)
    }
    if (ex.length) {
      const o = ex.filter((x) => x.outro_cliente).length
      const como = [...new Set(ex.map((x) => (x.motivo === 'telefone' ? 'pelo telefone' : 'pela chave Pix')))].join(' e ')
      ev.push(<Evento key="ex" h={t} cor="var(--amber)" titulo={`Ligado a ${ex.length} ${ex.length > 1 ? 'casos' : 'caso'} ${como}`}
        sub={[o ? `${o} em outras instituições` : '', ex.length - o ? `${ex.length - o} no ${CLIENTE.nome}` : ''].filter(Boolean).join(' · ') + ` · indicador ${ex[0].indicador_mascarado ?? ''}`} />)
    }
    if (ro.length) {
      ev.push(<Evento key="ro" h={t} cor="var(--blue)" titulo={`A IA reconheceu o mesmo roteiro em ${ro.length} ${ro.length > 1 ? 'casos' : 'caso'}`}
        sub={`Telefone e chave diferentes · similaridade de ${Math.round(ro[ro.length - 1].score * 100)}% a ${Math.round(ro[0].score * 100)}%`} />)
    }
    if (d.rede) {
      const R = redes.find((x) => x.codigo === d.rede)
      ev.push(
        <Evento key="rede" h={t} cor="var(--red)" titulo={<span style={{ color: 'var(--redInk)' }}>Faz parte da rede {d.rede}{R ? ` · ${R.n_casos} vítimas em 19 dias` : ''}</span>} sub={R ? `${R.nome} · ${R.status}` : undefined}>
          <div className="acts">
            <button className="b p" onClick={() => nav(`/app/acoes/${d.rede}?acao=bloqueio`)}>Bloquear contas laranja</button>
            <button className="b" onClick={() => nav(`/app/acoes/${d.rede}?acao=med`)}>Abrir MED</button>
            <button className="b" onClick={() => nav(`/app/rede/${d.rede}?revelar=1`)}>Ver a rede</button>
          </div>
        </Evento>,
      )
    }
  }
  return <>{ev}</>
}

function PainelCaso({ l, d, ligSel, setLigSel }: { l: Linha; d?: CasoDetalhe; ligSel: string | null; setLigSel: (x: string | null) => void }) {
  const { grafos } = useLookout()
  const nav = useNavigate()
  if (!d) {
    return (
      <>
        <h3>Casos ligados</h3>
        <div className="empty">{l.rascunho?.proc ? <><span className="spin" />Procurando na base compartilhada…</> : l.rascunho ? `Estruture o relato para procurar o mesmo golpista na base do ${CLIENTE.nome} e das outras instituições.` : <><span className="spin" />Carregando…</>}</div>
      </>
    )
  }
  const lig = d.ligacoes
  if (!lig.length) {
    return <><h3>Casos ligados</h3><div className="big">Nenhum ainda</div><div className="empty">Quando outro relato trouxer o mesmo telefone, chave ou roteiro, ele aparece aqui.</div></>
  }
  const o = lig.filter((x) => x.outro_cliente).length, det = lig.find((x) => x.caso_id === ligSel)
  return (
    <>
      <div><h3>Casos ligados diretamente</h3><div className="big">{lig.length} {lig.length > 1 ? 'casos' : 'caso'}</div><span className="lbl">{o ? `${o} em outras instituições · ` : ''}{lig.length - o} no {CLIENTE.nome}</span></div>
      {grafos[d.caso_id] && <div className="mbox"><MapaCaso g={grafos[d.caso_id]} raiz={d.caso_id} W={300} H={170} mini /></div>}
      <div>
        {lig.slice(0, 8).map((x) => (
          <button key={x.caso_id} className="lk-lig" onClick={() => setLigSel(ligSel === x.caso_id ? null : x.caso_id)} aria-expanded={ligSel === x.caso_id}>
            <span className="lt"><span className="mono">#{x.caso_id_curto}</span> · {x.outro_cliente ? 'Outra instituição' : x.nome_vitima ?? CLIENTE.nome}</span>
            <span className="st" style={{ color: x.motivo === 'roteiro' ? 'var(--blue)' : 'var(--amberInk)' }}>{x.motivo === 'roteiro' ? Math.round(x.score * 100) + '%' : 'exato'}</span>
            <span className="ls">{MOTIVO[x.motivo]}{x.indicador_mascarado && <> · <span className="mono">{x.indicador_mascarado}</span></>} · {quando(x.criado_em)}</span>
          </button>
        ))}
        {lig.length > 8 && <div className="lbl" style={{ paddingTop: 8 }}>+{lig.length - 8} na rede</div>}
      </div>
      {det && (
        <div className="det">
          <div className="r"><span>Caso</span><b className="mono">#{det.caso_id_curto}</b></div>
          <div className="r"><span>Instituição</span><span>{det.outro_cliente ? 'Outra instituição' : CLIENTE.nome}</span></div>
          <div className="r"><span>Golpe</span><span>{TIPO[det.tipologia]}</span></div>
          <div className="r"><span>Ligação</span><span>{MOTIVO[det.motivo]}</span></div>
          {det.outro_cliente && <div className="lock">Relato e dados da vítima ficam com a outra instituição. Você vê só o que liga os casos.</div>}
        </div>
      )}
      {d.rede && <div className="cta"><button className="b p" onClick={() => nav(`/app/rede/${d.rede}?revelar=1`)}>Abrir rede {d.rede}</button></div>}
    </>
  )
}

export function CaixaPage() {
  const { rascunhos, itens, detalhes, grafos, sel, setSel, carregarCaso, novoRelato, setRedeAtual } = useLookout()
  const setTopo = useTopo()
  const [filtro, setFiltro] = useState<'novos' | 'todos'>('novos')
  const [aba, setAba] = useState<'registro' | 'mapa'>('registro')
  const [ligSel, setLigSel] = useState<string | null>(null)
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

  const escolher = (k: string) => { setAlertaSel(null); setSel(k); setAba('registro'); setLigSel(null) }
  const n = d?.ligacoes.length ?? 0
  const sub = d
    ? [d.idade_vitima ? d.idade_vitima + ' anos' : null, d.registro.dinheiro.valor ? 'Pix de ' + brl(d.registro.dinheiro.valor) : null, TIPO[d.registro.contato.tipologia]].filter(Boolean).join(' · ')
    : l?.rascunho ? `${l.rascunho.canal} · aguardando estruturação` : 'Carregando…'

  return (
    <section className="view v-inbox">
      <div className="list">
        <div className="lh"><b>Caixa de entrada</b><button className="b" onClick={() => { novoRelato(); setFiltro('novos'); setAba('registro') }}>+ Novo relato</button></div>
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
            : <div className="lbl" style={{ padding: '0 16px 10px' }}>Nenhum Pix suspeito agora. O agente vigia os Pix dos clientes.</div>}
          <div className="lh" style={{ padding: '10px 16px 4px' }}><b style={{ fontSize: 13 }}>Relatos</b></div>
          {linhas.length ? linhas.map((x) => <ItemFila key={x.key} l={x} on={x.key === sel} onClick={() => escolher(x.key)} />) : <div className="lbl" style={{ padding: 16 }}>Nenhum relato novo. Veja em Todos.</div>}
        </div>
      </div>
      <div className="ctr">
        {alerta ? (
          <AlertaDetalhe a={alerta} onDecidido={(n) => { setAlertas((xs) => xs.map((x) => (x.id === n.id ? n : x))); if (n.caso_id) { setAlertaSel(null); setSel(n.caso_id) } }} />
        ) : !l ? (
          <div className="vazio"><b>Nenhum relato selecionado</b>Escolha um relato na caixa de entrada ou cole um novo.</div>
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
            ) : (
              <Registro l={l} d={d} />
            )}
          </>
        )}
      </div>
      <aside className="ins">{!alerta && l && <PainelCaso l={l} d={d} ligSel={ligSel} setLigSel={setLigSel} />}</aside>
    </section>
  )
}
