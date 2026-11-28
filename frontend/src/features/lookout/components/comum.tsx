/* Peças pequenas usadas em mais de uma tela. */
import { useEffect, useState, type ReactNode } from 'react'
import { api, ErroApi } from '../../../api'
import type { Acao, Rede, StatusRede } from '../../../types/contrato'
import { useLookout } from '../store'

export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M6 22 L16 10 L26 20" fill="none" stroke="#C9CED6" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="6" cy="22" r="4" fill="#8A94A6" />
      <circle cx="16" cy="10" r="4" fill="#8A94A6" />
      <circle cx="26" cy="20" r="4.5" fill="#F5A524" />
    </svg>
  )
}

/** Selo de confiança: verde ≥ 0,8 · âmbar 0,5–0,8 · cinza < 0,5 */
export const Selo = ({ c }: { c: number | null | undefined }) =>
  c == null ? null : <span className={`cf ${c >= 0.8 ? 'a' : c >= 0.5 ? 'm' : 'z'}`} title="Confiança da IA">{Math.round(c * 100)}%</span>

export const STATUS_COR: Record<StatusRede, [string, string]> = {
  contida: ['var(--ok)', 'var(--okInk)'],
  'em contenção': ['var(--blue)', 'var(--blueInk)'],
  crescendo: ['var(--red)', 'var(--redInk)'],
  ativa: ['var(--amber)', 'var(--amberInk)'],
}

export function Status({ cor, ink, children }: { cor: string; ink?: string; children: ReactNode }) {
  return <span className="st" style={{ color: ink }}><span className="dot" style={{ background: cor }} />{children}</span>
}

/** Item do registro do caso (linha do tempo com horário). */
export function Evento({ h, cor, titulo, sub, children }: { h: string; cor: string; titulo: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ev">
      <span className="et mono">{h}</span>
      <span className="ed" style={{ background: cor }} />
      <div>
        <div className="tt">{titulo}</div>
        {sub && <div className="ts">{sub}</div>}
        {children}
      </div>
    </div>
  )
}

function useCarregar<T>(fn: () => Promise<T>, deps: unknown[]) {
  const { avisar } = useLookout()
  const [dado, setDado] = useState<T | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    setErro(null)
    fn()
      .then((d) => vivo && setDado(d))
      .catch((e) => {
        if (!vivo) return
        if (!(e instanceof ErroApi)) console.error(e) // erro inesperado: deixa rastro para depurar
        const m = e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo.'
        setErro(m)
        avisar(m, true)
      })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return { dado, erro }
}

export function useRede(codigo: string) {
  const { versao } = useLookout()
  return useCarregar<Rede>(() => api.obterRede(codigo), [codigo, versao])
}
export function useAcoes(codigo: string) {
  const { versao } = useLookout()
  return useCarregar<Acao[]>(() => api.obterAcoes(codigo), [codigo, versao])
}

/** O que o cliente final vê no celular (ações pix e push). */
export function Celular({ acao, cliente }: { acao: Acao; cliente: string }) {
  if (acao.tela === 'pix') {
    return (
      <div className="phone" aria-label="Simulação da tela do cliente">
        <div className="scr">
          <div className="pix-s">
            <div className="sb"><span>9:41</span><span>●●● 5G</span></div>
            <div className="pix-h"><small>Pix para</small><b>{acao.documento_titulo}</b></div>
            <div className="pix-row"><small style={{ color: '#667' }}>Chave</small><div className="mono">con***@exemplo.com</div></div>
            <div className="sheet">
              <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
                <circle cx="20" cy="20" r="20" fill="#fff1d6" />
                <path d="M20 11 11 28h18z" fill="none" stroke="#c27c00" strokeWidth="2.2" strokeLinejoin="round" />
                <path d="M20 18v5M20 25.5v.5" stroke="#c27c00" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
              <h4>Pare. Este Pix tem cara de golpe.</h4>
              <p>{acao.documento}</p>
              <button className="b1" tabIndex={-1}>Cancelar o Pix</button>
              <button className="b2" tabIndex={-1}>Falar com o banco pelo app</button>
            </div>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="phone" aria-label="Simulação da tela do cliente">
      <div className="scr">
        <div className="lock-s">
          <div className="sb"><span /><span>●●● 5G</span></div>
          <div className="clock">08:00</div>
          <div className="notif">
            <small><b>{cliente}</b><span>agora</span></small>
            <p><b>{acao.documento_titulo}</b><br />{acao.documento}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
