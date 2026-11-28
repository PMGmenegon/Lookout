/* Rede 3D com react-force-graph-3d (ESPECIFICACAO §9.3). Carregado com React.lazy:
   se a lib falhar, a tela mostra uma mensagem no lugar do canvas e o resto continua funcionando. */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import ForceGraph3D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-3d'
import type { CasoRede, Indicador } from '../../../types/contrato'
import { brl, CLIENTE, ddmm, TIPO } from '../../../lib/formatos'
import type { PaletaGrafo } from '../tema'

export interface No {
  id: string
  k: 'caso' | 'tel' | 'chave'
  c?: CasoRede
  i?: Indicador
  raiz?: boolean
  own?: boolean
  ok?: boolean
  x?: number; y?: number; z?: number; vx?: number; vy?: number; vz?: number
}
export interface Lig { source: string | No; target: string | No; k: 'tel' | 'chave' | 'rot'; score?: number }
export interface Dados { nodes: No[]; links: Lig[] }

export interface Mapa3DApi {
  zoom: (k: number) => void
  centralizar: () => void
  voarPara: (id: string) => void
  setGiro: (v: boolean) => void
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const idDe = (x: string | No) => (typeof x === 'string' ? x : x.id)

export function corNo(n: No, p: PaletaGrafo) {
  if (n.k === 'caso') return n.raiz ? p.raiz : n.own ? p.cliente : p.outra
  if (n.ok) return p.contido
  return n.k === 'tel' ? p.telefone : n.i?.conta_propria ? p.conta : p.chave
}

function rotulo(n: No) {
  if (n.k === 'caso') {
    const c = n.c!
    return `<b>${n.raiz ? 'Caso de hoje · ' : ''}${c.proprio ? esc(c.nome_vitima ?? CLIENTE.nome) : 'Outra instituição'}</b><br>${TIPO[c.tipologia]} · ${ddmm(c.dia)}${c.proprio && c.valor ? ' · ' + brl(c.valor) : ''}`
  }
  const i = n.i!
  return `<b>${n.k === 'tel' ? 'Telefone' : i.conta_propria ? 'Conta laranja no ' + esc(CLIENTE.nome) : 'Chave Pix'}</b><br><span style="font-family:JetBrains Mono,monospace">${esc(i.rotulo)}</span>`
}

interface Props {
  dados: Dados
  sel: string | null
  vizinhos: Set<string>
  onSelecionar: (id: string | null) => void
  onParouGiro: () => void
  cores: PaletaGrafo
}

const MapaRede3D = forwardRef<Mapa3DApi, Props>(function MapaRede3D({ dados, sel, vizinhos, onSelecionar, onParouGiro, cores }, ref) {
  const fg = useRef<ForceGraphMethods<NodeObject<No>, LinkObject<No, Lig>>>(undefined)
  const caixa = useRef<HTMLDivElement>(null)
  const [tam, setTam] = useState({ w: 0, h: 0 })
  const tFit = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const ro = new ResizeObserver(() => setTam({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // forças: carga, distâncias e gravidade leve (enrola a cadeia num volume em vez de uma linha)
  useEffect(() => {
    const g = fg.current
    if (!g || !tam.w) return
    g.d3Force('charge')?.strength(-60)
    g.d3Force('link')?.distance((l: Lig) => (l.k === 'rot' ? 50 : 24))
    let ns: No[] = []
    const grav = Object.assign((a: number) => {
      ns.forEach((n) => {
        n.vx = (n.vx ?? 0) - (n.x ?? 0) * 0.035 * a
        n.vy = (n.vy ?? 0) - (n.y ?? 0) * 0.035 * a
        n.vz = (n.vz ?? 0) - (n.z ?? 0) * 0.035 * a
      })
    }, { initialize: (x: No[]) => { ns = x } })
    g.d3Force('gravidade', grav as never)
    const c = g.controls() as { autoRotate: boolean; autoRotateSpeed: number; enableDamping: boolean }
    c.autoRotate = true
    c.autoRotateSpeed = 0.55
    c.enableDamping = true
  }, [tam.w > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const enquadrar = () => {
    clearTimeout(tFit.current)
    tFit.current = setTimeout(() => {
      const g = fg.current
      if (!g || sel) return
      if (dados.nodes.length < 5) g.cameraPosition({ x: 0, y: 40, z: 260 }, { x: 0, y: 0, z: 0 }, 700)
      else g.zoomToFit(700, 70)
    }, 900)
  }
  useEffect(() => { enquadrar(); return () => clearTimeout(tFit.current) }, [dados]) // eslint-disable-line react-hooks/exhaustive-deps

  useImperativeHandle(ref, () => ({
    zoom: (k) => {
      const g = fg.current
      if (!g) return
      const p = (g.camera() as unknown as { position: { x: number; y: number; z: number } }).position
      g.cameraPosition({ x: p.x * k, y: p.y * k, z: p.z * k }, undefined, 400)
    },
    centralizar: () => enquadrar(),
    voarPara: (id) => {
      const g = fg.current, n = dados.nodes.find((x) => x.id === id)
      if (!g || !n || n.x == null) return
      const r = 1 + 110 / Math.hypot(n.x, n.y ?? 0, n.z || 1)
      g.cameraPosition({ x: n.x * r, y: (n.y ?? 0) * r, z: (n.z ?? 0) * r }, { x: n.x, y: n.y ?? 0, z: n.z ?? 0 }, 900)
    },
    setGiro: (v) => {
      const c = fg.current?.controls() as { autoRotate: boolean } | undefined
      if (c) c.autoRotate = v
    },
  }))

  return (
    <div ref={caixa} className="g3d" onPointerDown={onParouGiro}>
      {tam.w > 0 && (
        <ForceGraph3D<No, Lig>
          ref={fg}
          width={tam.w}
          height={tam.h}
          graphData={dados}
          controlType="orbit"
          backgroundColor={cores.fundo}
          showNavInfo={false}
          nodeRelSize={5}
          nodeResolution={20}
          nodeOpacity={0.95}
          nodeVal={(n) => (n.k === 'caso' ? (n.raiz ? 9 : n.own ? 3.2 : 2.4) : n.k === 'tel' ? 1.6 : n.i?.conta_propria ? 2.2 : 1.1)}
          nodeColor={(n) => (!sel || vizinhos.has(n.id) ? corNo(n, cores) : cores.apagado)}
          nodeLabel={rotulo}
          linkColor={(l) => {
            const base = l.k === 'tel' ? cores.ligTelefone : l.k === 'rot' ? cores.ligRoteiro : cores.ligChave
            if (!sel) return base
            return idDe(l.source as string | No) === sel || idDe(l.target as string | No) === sel ? base : cores.ligApagada
          }}
          linkWidth={(l) => (l.k === 'rot' ? 1.1 : l.k === 'tel' ? 1 : 0.6)}
          linkOpacity={0.85}
          linkDirectionalParticles={(l) => (l.k === 'rot' ? 3 : 0)}
          linkDirectionalParticleWidth={2.2}
          linkDirectionalParticleColor={() => cores.ligRoteiro}
          linkDirectionalParticleSpeed={0.006}
          onNodeClick={(n) => onSelecionar(n.id)}
          onBackgroundClick={() => onSelecionar(null)}
          d3VelocityDecay={0.3}
          cooldownTicks={160}
        />
      )}
    </div>
  )
})

export default MapaRede3D
