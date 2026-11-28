/* Estado da área do analista (§9 do protótipo). Dados do back vivem aqui; a UI de cada tela fica nela.
   Relatos ainda não estruturados (os do palco e os colados com "+ Novo relato") existem só no front:
   viram caso no POST /casos. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ErroApi } from '../../api'
import type { Anexo, CasoDetalhe, GrafoCaso, ItemCaixa, MimePrint, RedeResumo } from '../../types/contrato'
import { RELATOS_DEMO } from '../../dados/relatosDemo'
import { CLIENTE } from '../../lib/formatos'

export const MAX_PRINTS = 2
export const MAX_BYTES_PRINT = 4 * 1024 * 1024
const MIMES: MimePrint[] = ['image/png', 'image/jpeg', 'image/webp']

export interface PrintLocal {
  nome: string
  mime: MimePrint
  dados: string // base64, sem o prefixo "data:"
}

/** Imagem em base64 pronta para <img src>. */
export const urlDoPrint = (p: { mime: string; dados: string }) => `data:${p.mime};base64,${p.dados}`

/** Abre o print em outra aba. O navegador bloqueia link direto para "data:", então vai por um blob temporário. */
export function abrirPrint(p: { mime: string; dados: string }) {
  const bytes = Uint8Array.from(atob(p.dados), (c) => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: p.mime }))
  window.open(url, '_blank', 'noopener')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const lerArquivo = (f: File) => new Promise<string>((ok, falha) => {
  const leitor = new FileReader()
  leitor.onload = () => ok(String(leitor.result).split(',')[1] ?? '')
  leitor.onerror = () => falha(leitor.error)
  leitor.readAsDataURL(f)
})

export interface Rascunho {
  key: string
  nome: string
  canal: string
  idade: number | null
  relato: string
  prints: PrintLocal[] // imagens anexadas ao relato, enviadas no POST /casos
  criado_em: string
  proc: 0 | 1 | 2 // 0 parado · 1 lendo · 2 procurando ligações
  lento: boolean
  erro: string | null
}

const rascunhosIniciais = (): Rascunho[] =>
  RELATOS_DEMO.map((d, i) => ({
    key: d.id, nome: d.nome, canal: d.canal, idade: d.idade, relato: d.relato, prints: [],
    criado_em: new Date(new Date().setHours(8, 12 + i * 9, 0, 0)).toISOString(), proc: 0, lento: false, erro: null,
  }))

interface Store {
  rascunhos: Rascunho[]
  itens: ItemCaixa[]
  redes: RedeResumo[]
  detalhes: Record<string, CasoDetalhe>
  grafos: Record<string, GrafoCaso | null>
  anexos: Record<string, Anexo[]> // prints de cada caso do próprio cliente
  sel: string | null
  setSel: (k: string | null) => void
  marcados: Record<string, boolean[]>
  marcar: (chave: string, i: number, v: boolean, total: number) => void
  redeAtual: string
  setRedeAtual: (c: string) => void
  versao: number // sobe a cada execução: telas de rede e ações recarregam
  carregarCaso: (id: string) => Promise<void>
  estruturar: (key: string, relato: string) => Promise<void>
  novoRelato: () => string
  editarRascunho: (key: string, relato: string) => void
  anexarPrints: (key: string, arquivos: File[]) => Promise<void>
  removerPrint: (key: string, i: number) => void
  atualizar: () => Promise<void>
  aposExecucao: () => Promise<void>
  reiniciar: () => Promise<void>
  toast: { texto: string; erro?: boolean } | null
  avisar: (texto: string, erro?: boolean) => void
}

const Ctx = createContext<Store | null>(null)
export const useLookout = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('useLookout fora do LookoutProvider')
  return s
}

const msg = (e: unknown) => (e instanceof ErroApi ? e.message : 'Algo deu errado. Tente de novo.')

export function LookoutProvider({ children }: { children: ReactNode }) {
  const [rascunhos, setRascunhos] = useState<Rascunho[]>(rascunhosIniciais)
  const [itens, setItens] = useState<ItemCaixa[]>([])
  const [redes, setRedes] = useState<RedeResumo[]>([])
  const [detalhes, setDetalhes] = useState<Record<string, CasoDetalhe>>({})
  const [grafos, setGrafos] = useState<Record<string, GrafoCaso | null>>({})
  const [anexos, setAnexos] = useState<Record<string, Anexo[]>>({})
  const [sel, setSel] = useState<string | null>('maria')
  const [marcados, setMarcados] = useState<Record<string, boolean[]>>({})
  const [versao, setVersao] = useState(0)
  const [redeAtual, setRedeAtual] = useState('LK-07')
  const [toast, setToast] = useState<Store['toast']>(null)
  const tToast = useRef<ReturnType<typeof setTimeout>>(undefined)

  const avisar = useCallback((texto: string, erro?: boolean) => {
    setToast({ texto, erro })
    clearTimeout(tToast.current)
    tToast.current = setTimeout(() => setToast(null), erro ? 5000 : 2400)
  }, [])

  const atualizar = useCallback(async () => {
    try {
      const [i, r] = await Promise.all([api.listarCasos(), api.listarRedes()])
      setItens(i)
      setRedes(r)
    } catch (e) {
      avisar(msg(e), true)
    }
  }, [avisar])

  useEffect(() => { void atualizar() }, [atualizar])

  const carregarGrafo = useCallback(async (d: CasoDetalhe) => {
    if (!d.ligacoes.length) return setGrafos((g) => ({ ...g, [d.caso_id]: null }))
    try {
      const g = await api.grafoCaso(d.caso_id)
      setGrafos((x) => ({ ...x, [d.caso_id]: g }))
    } catch {
      setGrafos((x) => ({ ...x, [d.caso_id]: null })) // sem grafo, o resto da tela segue
    }
  }, [])

  const carregarAnexos = useCallback(async (id: string) => {
    try {
      const a = await api.anexosCaso(id)
      setAnexos((x) => ({ ...x, [id]: a }))
    } catch {
      setAnexos((x) => ({ ...x, [id]: [] })) // sem os prints, o resto da tela segue
    }
  }, [])

  const carregarCaso = useCallback(async (id: string) => {
    try {
      const d = await api.obterCaso(id)
      setDetalhes((x) => ({ ...x, [id]: d }))
      void carregarGrafo(d)
      void carregarAnexos(id)
    } catch (e) {
      avisar(msg(e), true)
    }
  }, [avisar, carregarGrafo, carregarAnexos])

  const mudar = (key: string, p: Partial<Rascunho>) => setRascunhos((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)))

  const estruturar = useCallback(async (key: string, relato: string) => {
    const r = rascunhos.find((x) => x.key === key)
    if (!r) return
    if (relato.trim().length < 20 && !r.prints.length) { // com print, o texto pode vir curto ou vazio
      mudar(key, { relato, erro: 'O relato está muito curto. Cole o texto completo que a vítima enviou.' })
      return
    }
    mudar(key, { relato, erro: null, proc: 1, lento: false })
    const t1 = setTimeout(() => mudar(key, { proc: 2 }), 900)
    const t2 = setTimeout(() => mudar(key, { lento: true }), 8000)
    try {
      const prints = r.prints.map(({ mime, dados }) => ({ mime, dados }))
      const d = await api.criarCaso({
        cliente_id: CLIENTE.id, relato, nome_vitima: r.nome, idade_vitima: r.idade, canal_entrada: r.canal,
        ...(prints.length ? { prints } : {}),
      })
      setDetalhes((x) => ({ ...x, [d.caso_id]: d }))
      setAnexos((x) => ({ ...x, [d.caso_id]: prints.map((p, i) => ({ ordem: i + 1, ...p })) }))
      setRascunhos((rs) => rs.filter((x) => x.key !== key))
      setSel((s) => (s === key ? d.caso_id : s))
      void carregarGrafo(d)
      await atualizar()
    } catch (e) {
      const m = msg(e)
      mudar(key, { proc: 0, lento: false, erro: e instanceof ErroApi && e.status === 422 ? m : null })
      if (!(e instanceof ErroApi && e.status === 422)) avisar(m, true) // 503 e rede: toast (§9.4)
    } finally {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [rascunhos, atualizar, avisar, carregarGrafo])

  const novoRelato = useCallback(() => {
    const key = 'novo-' + Date.now().toString(36)
    setRascunhos((rs) => [...rs, { key, nome: 'Relato sem identificação', canal: 'Colado pela analista', idade: null, relato: '', prints: [], criado_em: new Date().toISOString(), proc: 0, lento: false, erro: null }])
    setSel(key)
    return key
  }, [])

  const editarRascunho = useCallback((key: string, relato: string) => mudar(key, { relato }), [])

  const anexarPrints = useCallback(async (key: string, arquivos: File[]) => {
    const r = rascunhos.find((x) => x.key === key)
    if (!r || !arquivos.length) return
    if (r.prints.length + arquivos.length > MAX_PRINTS) return mudar(key, { erro: `Anexe no máximo ${MAX_PRINTS} imagens por relato.` })
    if (arquivos.some((f) => !MIMES.includes(f.type as MimePrint))) return mudar(key, { erro: 'Imagem inválida. Anexe um print em PNG, JPEG ou WebP.' })
    if (arquivos.some((f) => f.size > MAX_BYTES_PRINT)) return mudar(key, { erro: 'Imagem grande demais. O limite é 4 MB por print.' })
    try {
      const novos = await Promise.all(arquivos.map(async (f) => ({ nome: f.name, mime: f.type as MimePrint, dados: await lerArquivo(f) })))
      setRascunhos((rs) => rs.map((x) => (x.key === key ? { ...x, erro: null, prints: [...x.prints, ...novos].slice(0, MAX_PRINTS) } : x)))
    } catch {
      mudar(key, { erro: 'Não foi possível ler a imagem. Tente anexar de novo.' })
    }
  }, [rascunhos])

  const removerPrint = useCallback((key: string, i: number) =>
    setRascunhos((rs) => rs.map((x) => (x.key === key ? { ...x, erro: null, prints: x.prints.filter((_, j) => j !== i) } : x))), [])

  const marcar = useCallback((chave: string, i: number, v: boolean, total: number) =>
    setMarcados((m) => {
      const a = [...(m[chave] ?? Array(total).fill(false))]
      a[i] = v
      return { ...m, [chave]: a }
    }), [])

  const aposExecucao = useCallback(async () => {
    setVersao((v) => v + 1)
    await atualizar()
  }, [atualizar])

  const reiniciar = useCallback(async () => {
    try {
      await api.resetDemo()
    } catch (e) {
      return avisar(msg(e), true)
    }
    setRascunhos(rascunhosIniciais())
    setDetalhes({})
    setGrafos({})
    setAnexos({})
    setMarcados({})
    setSel('maria')
    setVersao((v) => v + 1)
    await atualizar()
    avisar('Demo reiniciada: relatos do palco limpos, base compartilhada mantida')
  }, [atualizar, avisar])

  const valor = useMemo<Store>(() => ({
    rascunhos, itens, redes, detalhes, grafos, anexos, sel, setSel, marcados, marcar, redeAtual, setRedeAtual, versao, carregarCaso, estruturar,
    novoRelato, editarRascunho, anexarPrints, removerPrint, atualizar, aposExecucao, reiniciar, toast, avisar,
  }), [rascunhos, itens, redes, detalhes, grafos, anexos, sel, marcados, marcar, redeAtual, versao, carregarCaso, estruturar, novoRelato, editarRascunho, anexarPrints, removerPrint, atualizar, aposExecucao, reiniciar, toast, avisar])

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}
