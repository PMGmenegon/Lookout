/* Agente de detecção: Pix suspeitos dos clientes chegam sozinhos na caixa, sem relato da vítima.
   A lista é atualizada a cada 8 s; "Simular Pix" injeta o movimento do dia da demo (POST /demo/simular). */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ErroApi } from '../../../api'
import type { Alerta } from '../../../types/contrato'
import { ANALISTA, brl, CLIENTE, quando } from '../../../lib/formatos'
import { useLookout } from '../store'
import { Status } from './comum'

const COR = { alto: ['var(--red)', 'var(--redInk)'], medio: ['var(--amber)', 'var(--amberInk)'] } as const

export function useAlertas() {
  const { avisar } = useLookout()
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [simulando, setSimulando] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)

  const atualizar = useCallback(async () => {
    try { setAlertas(await api.listarAlertas()) } catch { /* agente fora do ar: a caixa segue funcionando */ }
  }, [])
  useEffect(() => {
    void atualizar()
    const t = setInterval(atualizar, 8000)
    return () => clearInterval(t)
  }, [atualizar])

  const passo = useCallback(async () => {
    try {
      const r = await api.simularDemo()
      if (r.alerta) avisar(`Lookout detectou um Pix suspeito de ${r.alerta.cliente_nome ?? 'cliente'}`)
      if (!r.restantes) { setSimulando(false); clearInterval(timer.current) }
      await atualizar()
    } catch (e) {
      setSimulando(false); clearInterval(timer.current)
      avisar(e instanceof ErroApi ? e.message : 'Não foi possível simular.', true)
    }
  }, [atualizar, avisar])
  const alternarSimulacao = () => {
    if (simulando) { setSimulando(false); clearInterval(timer.current); return }
    setSimulando(true)
    void passo()
    timer.current = setInterval(passo, 6000)
  }
  useEffect(() => () => clearInterval(timer.current), [])
  return { alertas, setAlertas, atualizar, simulando, alternarSimulacao }
}

export function ItemAlerta({ a, on, onClick }: { a: Alerta; on: boolean; onClick: () => void }) {
  const [cor, ink] = COR[a.risco]
  return (
    <button className={`qi ${on ? 'on' : ''}`} onClick={onClick} aria-current={on || undefined} style={a.status !== 'novo' ? { opacity: 0.6 } : undefined}>
      <div className="q1"><b>{a.cliente_nome ?? 'Cliente'}</b><span className="lbl">{quando(a.criado_em)}</span></div>
      <div className="q2">
        <span>Pix de {brl(a.valor)}{a.rede ? ' · ' + a.rede : ''}</span>
        {a.status === 'novo' ? <Status cor={cor} ink={ink}>risco {a.risco === 'alto' ? 'alto' : 'médio'}</Status>
          : <Status cor="var(--grey)" ink="var(--mut)">{a.status}</Status>}
      </div>
    </button>
  )
}

export function AlertaDetalhe({ a, onDecidido }: { a: Alerta; onDecidido: (a: Alerta) => void }) {
  const nav = useNavigate()
  const { avisar, atualizar } = useLookout()
  const [enviando, setEnviando] = useState(false)
  const [cor, ink] = COR[a.risco]
  const decidir = async (decisao: 'confirmar' | 'descartar') => {
    setEnviando(true)
    try {
      const novo = await api.decidirAlerta(a.id, { cliente_id: CLIENTE.id, analista: ANALISTA, decisao })
      onDecidido(novo)
      if (decisao === 'confirmar') await atualizar()
      avisar(decisao === 'confirmar' ? 'Golpe confirmado · o caso entrou na caixa e na rede' : 'Alerta descartado')
    } catch (e) {
      avisar(e instanceof ErroApi ? e.message : 'Não foi possível registrar. Tente de novo.', true)
    } finally {
      setEnviando(false)
    }
  }
  return (
    <>
      <div className="ch">
        <div>
          <h1>{a.cliente_nome ?? 'Cliente'}{a.cliente_idade ? `, ${a.cliente_idade} anos` : ''}</h1>
          <p>Pix de {brl(a.valor)} para <span className="mono">{a.chave_mascarada}</span> · {quando(a.quando)}</p>
        </div>
        <span style={{ marginTop: 8 }}><Status cor={cor} ink={ink}>detectado pelo Lookout · risco {a.risco === 'alto' ? 'alto' : 'médio'}</Status></span>
      </div>
      <div style={{ padding: '4px 0 0' }}>
        <p className="sec">Por que o Lookout desconfiou</p>
        <ul style={{ margin: '6px 0 16px 18px', padding: 0, lineHeight: 1.7 }}>
          {a.motivos.map((m) => <li key={m}>{m}</li>)}
        </ul>
        <p className="lbl" style={{ marginBottom: 12 }}>Ninguém relatou este Pix. A cliente pode ainda não ter percebido o golpe.</p>
        {a.status === 'novo' ? (
          <div className="acts">
            <button className="b p" disabled={enviando} onClick={() => decidir('confirmar')}>Confirmar golpe e segurar o Pix</button>
            <button className="b" disabled={enviando} onClick={() => decidir('descartar')}>Descartar</button>
          </div>
        ) : (
          <div className="acts">
            <span className="lbl">{a.status === 'confirmado' ? 'Golpe confirmado' : 'Descartado'}{a.decidido_em ? ' · ' + quando(a.decidido_em) : ''}</span>
            {a.status === 'confirmado' && a.rede && <button className="b p" onClick={() => nav(`/app/acoes/${a.rede}?acao=bloqueio`)}>Agir na rede {a.rede}</button>}
          </div>
        )}
      </div>
    </>
  )
}
