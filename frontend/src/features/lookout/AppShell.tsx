/* Moldura: barra lateral fixa + barra do topo + tela da rota (ESPECIFICACAO §9.1). */
import { createContext, useContext, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { modoApi } from '../../api'
import { CLIENTE } from '../../lib/formatos'
import { BrandLogo } from '../../components/BrandLogo'
import { useAuthService } from '../auth/services/AuthServiceContext'
import { authErrorMessage } from '../auth/services/messages'
import { LookoutProvider, useLookout } from './store'
import { STATUS_COR, useAcoes } from './components/comum'
import { BotaoTema, TemaProvider, useTema } from './tema'
import './lookout.css'

/** Cada tela preenche a barra do topo (trilha e controles à direita). */
const TopoCtx = createContext<(t: { trilha: ReactNode; direita?: ReactNode }) => void>(() => {})
export const useTopo = () => useContext(TopoCtx)

const ICONES = {
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z" /></>,
  rede: <><circle cx="12" cy="5" r="2.2" /><circle cx="5" cy="19" r="2.2" /><circle cx="19" cy="19" r="2.2" /><path d="M12 7.2v4M12 11.2l-5.4 6M12 11.2l5.4 6" /></>,
  acoes: <><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
}
const Icone = ({ k }: { k: keyof typeof ICONES }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[k]}</svg>
)

function BarraLateral() {
  const { rascunhos, redes, itens, redeAtual, reiniciar, avisar } = useLookout()
  const { dado: acoes } = useAcoes(redeAtual)
  const pend = acoes ? acoes.filter((a) => !a.executada_em).length : ''
  const navigate = useNavigate()
  const auth = useAuthService()
  const [saindo, setSaindo] = useState(false)

  const sair = async () => {
    setSaindo(true)
    const result = await auth.signOut()
    if (!result.ok) {
      avisar(authErrorMessage(result.error.code, 'signOut'), true)
      setSaindo(false)
    }
  }
  // A base vem de /redes e /casos: casos do cliente = itens; total = casos em redes + avulsos do cliente.
  const doCliente = itens.length
  const totalBase = redes.reduce((s, r) => s + r.n_casos, 0) + itens.filter((i) => !i.rede).length
  return (
    <aside className="side">
      <div className="brand"><BrandLogo /></div>
      <nav className="nav" aria-label="Principal">
        <NavLink to="/app" end className={({ isActive }) => (isActive ? 'on' : '')}><Icone k="inbox" />Caixa de entrada<span className="n">{rascunhos.length || ''}</span></NavLink>
        <NavLink to={`/app/rede/${redeAtual}`} className={({ isActive }) => (isActive ? 'on' : '')}><Icone k="rede" />Mapa da rede</NavLink>
        <NavLink to={`/app/acoes/${redeAtual}`} className={({ isActive }) => (isActive ? 'on' : '')}><Icone k="acoes" />Ações<span className="n">{pend}</span></NavLink>
      </nav>
      <div className="sh">Redes ativas</div>
      <div>
        {redes.map((r) => {
          const [cor] = STATUS_COR[r.status]
          return (
            <NavLink key={r.codigo} to={`/app/rede/${r.codigo}`} className={({ isActive }) => `rd ${isActive ? 'on' : ''}`}>
              <span className="dot" style={{ background: cor }} />
              <span><b>{r.codigo}</b> · {r.nome}<small>{r.status}</small></span>
              <span className="n">{r.n_casos}</span>
            </NavLink>
          )
        })}
      </div>
      <div className="sh">Base compartilhada</div>
      <div className="pool">
        <div><span><span className="dot" style={{ background: 'var(--blue)', marginRight: 7 }} />{CLIENTE.nome}</span><span>{doCliente} casos</span></div>
        <div><span><span className="dot" style={{ background: 'var(--grey)', marginRight: 7 }} />Outras (4)</span><span>{Math.max(0, totalBase - doCliente)} casos</span></div>
      </div>
      <div className="org">
        <div className="lg">{CLIENTE.nome[0]}</div>
        <div><b>{CLIENTE.nome}</b><span>Prevenção a fraudes · Pix</span></div>
        <BotaoTema />
      </div>
      <button className="reset" title="Equivale a dados/reset_demo.py" onClick={async () => { await reiniciar(); navigate('/app') }}>Reiniciar demo</button>
      {auth.isConfigured && <button type="button" className="reset" onClick={sair} disabled={saindo}>{saindo ? 'Saindo…' : 'Sair'}</button>}
      {import.meta.env.DEV && <div className="modo" style={{ padding: '4px 10px' }}>{modoApi}</div>}
    </aside>
  )
}

function Toast() {
  const { toast } = useLookout()
  return toast ? <div className={`toast ${toast.erro ? 'erro' : ''}`} role={toast.erro ? 'alert' : 'status'}>{toast.texto}</div> : null
}

function Moldura() {
  const [topo, setTopo] = useState<{ trilha: ReactNode; direita?: ReactNode }>({ trilha: null })
  const { tema } = useTema()
  return (
    <TopoCtx.Provider value={setTopo}>
      <div className="lk" data-tema={tema}>
        <BarraLateral />
        <div className="main">
          <div className="tb">
            <div className="crumb">{topo.trilha}</div>
            <div className="tbr">{topo.direita}</div>
            <div className="av" aria-label="Ana Ribeiro">AR</div>
          </div>
          <Outlet />
        </div>
        <Toast />
      </div>
    </TopoCtx.Provider>
  )
}

export function AppShell() {
  return (
    <TemaProvider>
      <LookoutProvider>
        <Moldura />
      </LookoutProvider>
    </TemaProvider>
  )
}
