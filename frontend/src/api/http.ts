/* Back real (FastAPI). Rotas em docs/api.md e ESPECIFICACAO §8. */
import type { Api } from './tipos'
import { ErroApi } from './tipos'
import { CLIENTE } from '../lib/formatos'

const BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const PADRAO: Record<number, string> = {
  404: 'Não encontrado.',
  422: 'O relato não pôde ser lido. Confira o texto.',
  503: 'A IA demorou para responder. Tente de novo.',
}

async function chamar<T>(caminho: string, init?: RequestInit): Promise<T> {
  let r: Response
  try {
    r = await fetch(BASE + caminho, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  } catch {
    throw new ErroApi('Não foi possível falar com o servidor. Confira a conexão.')
  }
  if (!r.ok) {
    let detalhe = ''
    try {
      const j = await r.json()
      detalhe = typeof j.detail === 'string' ? j.detail : ''
    } catch {
      /* corpo sem JSON */
    }
    throw new ErroApi(detalhe || PADRAO[r.status] || `Erro no servidor (${r.status}).`, r.status)
  }
  return (r.status === 204 ? undefined : await r.json()) as T
}

const q = `cliente_id=${encodeURIComponent(CLIENTE.id)}`
const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export const apiHttp: Api = {
  listarCasos: () => chamar(`/casos?${q}`),
  criarCaso: (e) => chamar('/casos', post(e)),
  obterCaso: (id) => chamar(`/casos/${id}?${q}`),
  grafoCaso: (id) => chamar(`/casos/${id}/grafo?${q}`),
  anexosCaso: (id) => chamar(`/casos/${id}/anexos?${q}`),
  listarRedes: () => chamar(`/redes?${q}`),
  obterRede: (c) => chamar(`/redes/${encodeURIComponent(c)}?${q}`),
  obterAcoes: (c) => chamar(`/redes/${encodeURIComponent(c)}/acoes?${q}`),
  executarAcao: (id, e) => chamar(`/acoes/${id}/execucoes`, post(e)),
  resetDemo: () => chamar('/demo/reset', { method: 'POST' }),
  listarAlertas: () => chamar(`/alertas?${q}`),
  decidirAlerta: (id, e) => chamar(`/alertas/${id}/decisao`, post(e)),
  simularDemo: () => chamar('/demo/simular', { method: 'POST' }),
}
