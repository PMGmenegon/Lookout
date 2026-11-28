/* Tema claro (off-white) e escuro (midnight) da área do analista.
   As cores da interface estão em lookout.css (tokens em .lk e .lk[data-tema="escuro"]).
   Aqui fica só o que não lê CSS: o grafo 3D (three.js) precisa das cores em hex. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Tema = 'claro' | 'escuro'
const CHAVE = 'lookout:tema'

export interface PaletaGrafo {
  fundo: string
  raiz: string; cliente: string; outra: string
  telefone: string; chave: string; conta: string; contido: string
  ligTelefone: string; ligChave: string; ligRoteiro: string
  apagado: string; ligApagada: string
}

export const PALETA_GRAFO: Record<Tema, PaletaGrafo> = {
  claro: {
    fundo: '#f7f5f0',
    raiz: '#f5a524', cliente: '#3b6ea8', outra: '#b7bdc7',
    telefone: '#e8a23a', chave: '#16202e', conta: '#e5484d', contido: '#30a46c',
    ligTelefone: '#f0b54a', ligChave: '#c3c8d0', ligRoteiro: '#3b6ea8',
    apagado: 'rgba(190,196,205,0.25)', ligApagada: 'rgba(200,205,212,0.18)',
  },
  escuro: {
    fundo: '#0a0e14',
    raiz: '#f5a524', cliente: '#36a9e1', outra: '#5b6678',
    telefone: '#e8a23a', chave: '#e6e2d8', conta: '#f06a6e', contido: '#13bfa5',
    ligTelefone: '#c98a2e', ligChave: '#3a4656', ligRoteiro: '#36a9e1',
    apagado: 'rgba(70,82,98,0.35)', ligApagada: 'rgba(50,60,74,0.3)',
  },
}

const inicial = (): Tema => {
  try {
    const salvo = localStorage.getItem(CHAVE)
    if (salvo === 'claro' || salvo === 'escuro') return salvo
  } catch {
    /* sem localStorage (modo privado): segue no padrão */
  }
  return 'claro'
}

const Ctx = createContext<{ tema: Tema; alternar: () => void }>({ tema: 'claro', alternar: () => {} })
export const useTema = () => useContext(Ctx)

export function TemaProvider({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<Tema>(inicial)
  useEffect(() => {
    try { localStorage.setItem(CHAVE, tema) } catch { /* idem */ }
  }, [tema])
  const alternar = useCallback(() => setTema((t) => (t === 'claro' ? 'escuro' : 'claro')), [])
  return <Ctx.Provider value={{ tema, alternar }}>{children}</Ctx.Provider>
}

/** Botão sutil de alternar o tema (fica no cartão do usuário, na barra lateral). */
export function BotaoTema() {
  const { tema, alternar } = useTema()
  const escuro = tema === 'escuro'
  const rotulo = escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'
  return (
    <button className="tema" onClick={alternar} aria-label={rotulo} title={rotulo}>
      {escuro ? (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
        </svg>
      )}
    </button>
  )
}
