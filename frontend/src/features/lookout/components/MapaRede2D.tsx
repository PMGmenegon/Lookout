/* Rede em 2D com react-force-graph-2d. Cada tipo de ponto tem um símbolo: vítima, golpista (telefone),
   conta recebedora (laranja) e instituição financeira. Carregado com React.lazy, como o mapa 3D era. */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-2d'
import type { CasoRede, Indicador } from '../../../types/contrato'
import { brl, CLIENTE, ddmm, TIPO } from '../../../lib/formatos'
import type { PaletaGrafo } from '../tema'

export interface No {
  id: string
  k: 'caso' | 'tel' | 'chave' | 'inst'
  c?: CasoRede
  i?: Indicador
  raiz?: boolean
  own?: boolean
  ok?: boolean
  nome?: string
  x?: number; y?: number; vx?: number; vy?: number
}
export interface Lig { source: string | No; target: string | No; k: 'tel' | 'chave' | 'rot' | 'inst'; score?: number }
export interface Dados { nodes: No[]; links: Lig[] }

export interface MapaApi {
  zoom: (k: number) => void
  centralizar: () => void
  voarPara: (id: string) => void
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const idDe = (x: string | No) => (typeof x === 'string' ? x : x.id)

/* Símbolos em viewBox 24×24 (desenhados em branco sobre o círculo colorido). */
export const ICONE = {
  vitima: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0z',
  golpista: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.1.37 2.3.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z',
  laranja: 'M3 7a2 2 0 0 1 2-2h13v3h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm13 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  banco: 'M12 2 2 7v2h20V7zM4 10v8h3v-8zm6.5 0v8h3v-8zM17 10v8h3v-8zM2 20v2h20v-2z',
}
const P2D: Partial<Record<keyof typeof ICONE, Path2D>> = {}
const caminho = (k: keyof typeof ICONE) => (P2D[k] ??= new Path2D(ICONE[k]))

export function corNo(n: No, p: PaletaGrafo) {
  if (n.k === 'inst') return n.own ? p.cliente : p.outra
  if (n.k === 'caso') return n.raiz ? p.raiz : n.own ? p.cliente : p.outra
  if (n.ok) return p.contido
  return n.k === 'tel' ? p.telefone : n.i?.conta_propria ? p.conta : p.chave
}
const iconeDe = (n: No): keyof typeof ICONE => (n.k === 'caso' ? 'vitima' : n.k === 'tel' ? 'golpista' : n.k === 'inst' ? 'banco' : 'laranja')
const raio = (n: No) => (n.k === 'inst' ? 13 : n.k === 'caso' ? (n.raiz ? 12 : 7) : n.i?.conta_propria ? 8 : 6.5)

function rotulo(n: No) {
  if (n.k === 'inst') return `<b>${esc(n.nome ?? '')}</b>`
  if (n.k === 'caso') {
    const c = n.c!
    return `<b>${n.raiz ? 'Caso de hoje · ' : ''}Vítima · ${c.proprio ? esc(c.nome_vitima ?? CLIENTE.nome) : 'outra instituição'}</b><br>${TIPO[c.tipologia]} · ${ddmm(c.dia)}${c.proprio && c.valor ? ' · ' + brl(c.valor) : ''}`
  }
  const i = n.i!
  return `<b>${n.k === 'tel' ? 'Golpista (telefone)' : i.conta_propria ? 'Conta laranja no ' + esc(CLIENTE.nome) : 'Conta recebedora (laranja)'}</b><br>${esc(i.rotulo)}`
}

interface Props {
  dados: Dados
  sel: string | null
  vizinhos: Set<string>
  onSelecionar: (id: string | null) => void
  cores: PaletaGrafo
}

const MapaRede2D = forwardRef<MapaApi, Props>(function MapaRede2D({ dados, sel, vizinhos, onSelecionar, cores }, ref) {
  const fg = useRef<ForceGraphMethods<NodeObject<No>, LinkObject<No, Lig>>>(undefined)
  const caixa = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 0, h: 0 })
  const tFit = useRef<ReturnType<typeof setTimeout>>(undefined)
  const ajustado = useRef(false)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const g = fg.current
    if (!g || !tam.w) return
    g.d3Force('charge')?.strength(-90)
    const link = g.d3Force('link') as { distance: (f: (l: Lig) => number) => { strength: (f: (l: Lig) => number) => void } } | undefined
    link?.distance((l) => (l.k === 'inst' ? 140 : l.k === 'rot' ? 70 : 34)).strength((l) => (l.k === 'inst' ? 0.04 : 0.6))
  }, [tam.w > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const enquadrar = () => {
    clearTimeout(tFit.current)
    tFit.current = setTimeout(() => { if (!sel) fg.current?.zoomToFit(600, 50) }, 800)
  }
  useEffect(() => { ajustado.current = false; enquadrar(); return () => clearTimeout(tFit.current) }, [dados]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    zoom: (k) => { const g = fg.current; if (g) g.zoom(g.zoom() / k, 300) },
    centralizar: () => fg.current?.zoomToFit(600, 50),
    voarPara: (id) => {
      const n = dados.nodes.find((x) => x.id === id)
      if (!fg.current || !n || n.x == null) return
      fg.current.centerAt(n.x, n.y, 600)
      fg.current.zoom(Math.max(fg.current.zoom(), 2.2), 600)
    },
  }))

  const visivel = (n: No) => !sel || vizinhos.has(n.id)

  return (
    <div ref={caixa} className="g3d">
      {tam.w > 0 && (
        <ForceGraph2D<No, Lig>
          ref={fg}
          width={tam.w}
          height={tam.h}
          graphData={dados}
          backgroundColor={cores.fundo}
          nodeLabel={rotulo}
          nodeRelSize={1}
          nodeVal={(n) => raio(n) ** 2}
          nodeCanvasObject={(n, ctx, escala) => {
            const r = raio(n), x = n.x ?? 0, y = n.y ?? 0
            ctx.globalAlpha = visivel(n) ? 1 : 0.18
            ctx.beginPath()
            if (n.k === 'caso') ctx.arc(x, y, r, 0, 2 * Math.PI)
            else ctx.roundRect(x - r, y - r, 2 * r, 2 * r, r * 0.35)
            ctx.fillStyle = corNo(n, cores)
            ctx.fill()
            if (n.raiz || n.id === sel) {
              ctx.lineWidth = 2 / escala
              ctx.strokeStyle = cores.chave
              ctx.stroke()
            }
            const s = (r * 1.25) / 24
            ctx.save()
            ctx.translate(x - 12 * s, y - 12 * s)
            ctx.scale(s, s)
            ctx.fillStyle = '#ffffff'
            ctx.fill(caminho(iconeDe(n)))
            ctx.restore()
            if (n.k === 'inst' || n.raiz) {
              const t = n.k === 'inst' ? n.nome ?? '' : 'Caso de hoje'
              ctx.font = `600 ${11 / escala}px Inter, system-ui, sans-serif`
              ctx.textAlign = 'center'
              ctx.textBaseline = 'top'
              ctx.fillStyle = cores.chave
              ctx.fillText(t, x, y + r + 3 / escala)
            }
            ctx.globalAlpha = 1
          }}
          nodePointerAreaPaint={(n, cor, ctx) => {
            ctx.fillStyle = cor
            ctx.beginPath()
            ctx.arc(n.x ?? 0, n.y ?? 0, raio(n) + 2, 0, 2 * Math.PI)
            ctx.fill()
          }}
          linkColor={(l) => {
            const base = l.k === 'tel' ? cores.ligTelefone : l.k === 'rot' ? cores.ligRoteiro : l.k === 'inst' ? cores.ligApagada : cores.ligChave
            if (!sel || l.k === 'inst') return base
            return idDe(l.source) === sel || idDe(l.target) === sel ? base : cores.ligApagada
          }}
          linkWidth={(l) => (l.k === 'rot' ? 1.6 : l.k === 'inst' ? 0.6 : 1.2)}
          linkLineDash={(l) => (l.k === 'rot' ? [4, 3] : l.k === 'inst' ? [2, 4] : null)}
          onNodeClick={(n) => onSelecionar(n.k === 'inst' ? null : n.id)}
          onBackgroundClick={() => onSelecionar(null)}
          cooldownTicks={160}
          onEngineStop={() => { if (!ajustado.current && !sel) { ajustado.current = true; fg.current?.zoomToFit(400, 50) } }}
        />
      )}
    </div>
  )
})

export default MapaRede2D
