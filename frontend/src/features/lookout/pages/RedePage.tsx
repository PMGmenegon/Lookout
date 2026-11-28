/* Mapa da rede (ESPECIFICACAO §9.1 e §9.3): mapa e painel da rede. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { brl, brlK, CLIENTE, ddmm, TIPO } from '../../../lib/formatos'
import { useLookout } from '../store'
import { useTopo } from '../AppShell'
import { Status, STATUS_COR, useAcoes, useRede } from '../components/comum'
import { MapaRede } from '../components/MapaRede'

export function RedePage() {
  const { codigo = 'LK-07' } = useParams()
  const nav = useNavigate()
  const setTopo = useTopo()
  const { setRedeAtual } = useLookout()
  const { dado: rede, erro } = useRede(codigo)
  const { dado: acoes } = useAcoes(codigo)
  const [sel, setSel] = useState<string | null>(null)
  const [rodada, setRodada] = useState(0)

  useEffect(() => { setRedeAtual(codigo); setSel(null) }, [codigo, setRedeAtual])
  useEffect(() => {
    const n = acoes ? acoes.filter((a) => a.executada_em).length : 0
    setTopo({
      trilha: <><span>Redes</span><span>›</span><b>{codigo}{rede ? ' · ' + rede.titulo : ''}</b></>,
      direita: <div className="seg"><button className="on">Mapa</button><button onClick={() => nav(`/app/acoes/${codigo}`)}>Ações · {n} de {acoes?.length ?? 9}</button></div>,
    })
  }, [codigo, rede, acoes, setTopo, nav])

  if (erro) return <section className="view"><div className="vazio"><b>Não foi possível abrir a rede {codigo}</b>{erro}</div></section>
  if (!rede) return <section className="view"><div className="vazio"><span className="spin" />Carregando a rede…</div></section>

  const [cor, ink] = STATUS_COR[rede.status]
  const contas = rede.indicadores.filter((i) => i.tipo === 'chave_pix' && i.conta_propria)
  const pendentes = contas.filter((i) => !i.contido)
  const bloqueio = acoes?.find((a) => a.id === 'bloqueio')
  const podeBloquear = pendentes.length > 0 && !!bloqueio && !bloqueio.executada_em
  const nExec = acoes?.filter((a) => a.executada_em).length ?? 0
  const caso = rede.casos.find((c) => c.id === sel)
  const ind = rede.indicadores.find((i) => i.id === sel)
  const inst = sel === 'inst:cliente' ? CLIENTE.nome : sel === 'inst:outras' ? 'Outras instituições' : null
  const uso = ind ? rede.casos.filter((c) => c.telefone_id === ind.id || c.chave_id === ind.id) : []
  const abrirBloqueio = () => nav(`/app/acoes/${codigo}?acao=bloqueio`)
  const abrirAcoes = () => nav(`/app/acoes/${codigo}`)

  return (
    <section className="view v-rede">
      <div className="stage">
        <MapaRede key={rede.codigo} rede={rede} sel={sel} onSelecionar={setSel} rodada={rodada} />
        <button className="ov nn-replay b" aria-label="Rever a montagem da rede" title="Rever a montagem da rede" onClick={() => setRodada((r) => r + 1)}>↻</button>
        <div className="ov nn-leg">
          {[[CLIENTE.nome, 'var(--blue)'], ['Outra instituição', 'var(--grey)'], [`Conta laranja no ${CLIENTE.nome}`, 'var(--red)'], ['Contido', 'var(--ok)']].map(([texto, cor]) => (
            <span key={texto}><i style={{ background: cor }} />{texto}</span>
          ))}
        </div>
      </div>
      <aside className="ins">
        <div><h3>{rede.codigo}</h3><div className="big">{rede.nome}</div><Status cor={cor} ink={ink}>{rede.status}</Status></div>
        <div className="dl">
          <div><b>{rede.casos.length}</b><span>vítimas</span></div>
          <div><b>{brlK(rede.casos.filter((c) => c.proprio).reduce((s, c) => s + (c.valor ?? 0), 0))}</b><span>perdidos no {CLIENTE.nome}</span></div>
          <div><b>{contas.length}</b><span>contas laranja no {CLIENTE.nome}</span></div>
        </div>
        {caso ? (
          <div className="det">
            <div style={{ marginBottom: 4 }}><b>{caso.id === rede.caso_raiz ? 'Caso de hoje' : caso.proprio ? caso.nome_vitima ?? CLIENTE.nome : 'Vítima em outra instituição'}</b></div>
            <div className="r"><span>Data</span><span>{ddmm(caso.dia)}</span></div>
            <div className="r"><span>Golpe</span><span>{TIPO[caso.tipologia]}</span></div>
            {caso.proprio ? <div className="r"><span>Valor</span><span>{brl(caso.valor) ?? '—'}</span></div>
              : <span className="lbl">Dados com a outra instituição</span>}
          </div>
        ) : ind ? (
          <div className="det">
            <div style={{ marginBottom: 4 }}><b>{ind.tipo === 'telefone' ? 'Golpista' : ind.conta_propria ? `Conta laranja no ${CLIENTE.nome}` : 'Conta recebedora'}</b></div>
            <div className="mono" style={{ marginBottom: 6 }}>{ind.rotulo}</div>
            <div className="r"><span>Vítimas</span><span>{uso.length}</span></div>
            {ind.tipo === 'chave_pix' && <div className="r"><span>Valor no {CLIENTE.nome}</span><span>{brl(uso.filter((c) => c.proprio).reduce((s, c) => s + (c.valor ?? 0), 0))}</span></div>}
            <div className="r"><span>Situação</span><span style={{ color: ind.contido ? 'var(--okInk)' : undefined }}>{ind.contido ? 'contido' : 'ativo'}</span></div>
            {ind.tipo === 'chave_pix' && ind.conta_propria && !ind.contido && podeBloquear && (
              <div className="acts"><button className="b p" onClick={abrirBloqueio}>Bloquear cautelarmente</button></div>
            )}
          </div>
        ) : inst ? (
          <div className="det"><div style={{ marginBottom: 4 }}><b>{inst}</b></div>
            <div className="r"><span>Contas</span><span>{rede.indicadores.filter((i) => i.tipo === 'chave_pix' && i.conta_propria === (sel === 'inst:cliente') && rede.casos.some((c) => c.chave_id === i.id)).length}</span></div>
          </div>
        ) : <span className="lbl">Clique num ponto para ver detalhes.</span>}
        <div className="cta">
          {podeBloquear && <button className="b p" onClick={abrirBloqueio}>Bloquear {pendentes.length} contas laranja</button>}
          <button className={`b ${podeBloquear ? '' : 'p'}`} onClick={abrirAcoes}>Ações da rede · {nExec} de {acoes?.length ?? 9}</button>
        </div>
      </aside>
    </section>
  )
}
