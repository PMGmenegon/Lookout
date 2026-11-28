/* Tema claro (off-white) e escuro (midnight) da área do analista.
   As cores da interface estão em lookout.css (tokens em .lk e .lk[data-tema="escuro"]). */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type Tema = 'claro' | 'escuro'
const CHAVE = 'lookout:tema'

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
