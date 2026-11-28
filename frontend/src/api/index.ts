/* Único ponto de acesso ao back (ESPECIFICACAO §9.5).
   VITE_USE_MOCK=true (padrão) → tudo simulado no navegador; false → tudo no back.
   VITE_API_HTTP=casos,redes → só esses grupos no back, o resto mock (para integrar aos poucos).
   Grupos: casos (lista, criar, obter, grafo) · redes (lista, rede) · acoes (ações, execuções) · demo (reset) · alertas (agente).
   Atenção: o mock e o back têm bases diferentes; ligue juntos os grupos que trocam ids (casos+redes). */
import type { Api } from './tipos'
import { apiHttp } from './http'
import { apiMock } from './mock'

type Grupo = 'casos' | 'redes' | 'acoes' | 'demo' | 'alertas'
const tudoMock = import.meta.env.VITE_USE_MOCK !== 'false'
const http = new Set(String(import.meta.env.VITE_API_HTTP ?? '').split(',').map((s) => s.trim()).filter(Boolean))
const usa = (g: Grupo): Api => (!tudoMock || http.has(g) ? apiHttp : apiMock)
export const casosEmMock = usa('casos') === apiMock

export const api: Api = {
  listarCasos: () => usa('casos').listarCasos(),
  criarCaso: (e) => usa('casos').criarCaso(e),
  obterCaso: (id) => usa('casos').obterCaso(id),
  grafoCaso: (id) => usa('casos').grafoCaso(id),
  anexosCaso: (id) => usa('casos').anexosCaso(id),
  listarRedes: () => usa('redes').listarRedes(),
  obterRede: (c) => usa('redes').obterRede(c),
  obterAcoes: (c) => usa('acoes').obterAcoes(c),
  executarAcao: (id, e) => usa('acoes').executarAcao(id, e),
  resetDemo: () => usa('demo').resetDemo(),
  listarAlertas: () => usa('alertas').listarAlertas(),
  decidirAlerta: (id, e) => usa('alertas').decidirAlerta(id, e),
  simularDemo: () => usa('alertas').simularDemo(),
}

export const modoApi = (['casos', 'redes', 'acoes', 'demo', 'alertas'] as Grupo[])
  .map((g) => `${g}:${usa(g) === apiHttp ? 'http' : 'mock'}`)
  .join(' · ')
export { ErroApi } from './tipos'
