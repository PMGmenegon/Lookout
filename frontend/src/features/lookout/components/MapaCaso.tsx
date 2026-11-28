/* Mapa 2D do caso: colunas por distância ao caso (esquerda → direita). Versão mini no painel. */
import type { GrafoCaso } from '../../../types/contrato'
import { CLIENTE } from '../../../lib/formatos'

export function MapaCaso({ g, raiz, W, H, mini }: { g: GrafoCaso | null | undefined; raiz: string; W: number; H: number; mini?: boolean }) {
  if (!g || g.nodes.length < 2 || !g.nodes.some((n) => n.id === raiz)) return null
  const viz = (id: string) => g.edges.filter((e) => e.source === id || e.target === id).map((e) => (e.source === id ? e.target : e.source))
  const dist = new Map([[raiz, 0]]), fila = [raiz]
  while (fila.length) {
    const a = fila.shift()!
    viz(a).forEach((v) => { if (!dist.has(v)) { dist.set(v, dist.get(a)! + 1); fila.push(v) } })
  }
  const cols: (typeof g.nodes)[] = []
  g.nodes.forEach((n) => { const d = dist.get(n.id) ?? 0; (cols[d] = cols[d] || []).push(n) })
  const P: Record<string, [number, number]> = {}, px = mini ? 26 : 90, py = mini ? 16 : 44, nc = cols.length
  cols.forEach((col, d) => {
    if (!col) return
    const x = nc === 1 ? W / 2 : px + (d * (W - 2 * px)) / (nc - 1)
    const ordem = new Map(col.map((n) => {
      const ps = viz(n.id).filter((v) => P[v])
      return [n.id, ps.length ? ps.reduce((s, v) => s + P[v][1], 0) / ps.length : 0]
    }))
    col.sort((a, b) => ordem.get(a.id)! - ordem.get(b.id)!)
    col.forEach((n, i) => { P[n.id] = [x, col.length === 1 ? H / 2 : py + (i * (H - 2 * py)) / (col.length - 1)] })
  })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }} role="img" aria-label="Mapa dos casos ligados">
      {g.edges.map((e, i) => {
        const a = P[e.source], b = P[e.target]
        if (!a || !b) return null
        return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} style={{ stroke: e.label === 'roteiro' ? 'var(--blue)' : e.label === 'telefone' ? 'var(--amber)' : 'var(--mut2)' }} strokeWidth={mini ? 1.2 : 1.7} strokeDasharray={e.label === 'roteiro' ? '5 4' : undefined} opacity={0.9} />
      })}
      {g.nodes.map((n) => {
        const [x, y] = P[n.id]
        const texto = { fontSize: 12, style: { fill: 'var(--ink2)', stroke: 'var(--surface)' }, paintOrder: 'stroke' as const, strokeWidth: 4 }
        if (n.type === 'caso') {
          const eh = n.id === raiz, r = eh ? (mini ? 7 : 11) : mini ? 4.5 : 8
          return (
            <g key={n.id}>
              {eh && <circle cx={x} cy={y} r={r + 6} style={{ fill: 'var(--amber)' }} opacity={0.18} />}
              <circle cx={x} cy={y} r={r} style={{ fill: eh ? 'var(--amber)' : n.proprio ? 'var(--blue)' : 'var(--grey)', stroke: 'var(--surface)' }} strokeWidth={2} />
              {!mini && <text x={x} y={y + r + 15} textAnchor="middle" {...texto}>{eh ? 'este caso' : n.proprio ? n.label || CLIENTE.nome : 'outra instituição'}</text>}
            </g>
          )
        }
        const q = mini ? 4.5 : 7
        return (
          <g key={n.id}>
            {n.type === 'telefone'
              ? <rect x={x - q} y={y - q} width={2 * q} height={2 * q} rx={2} style={{ fill: 'var(--amber)' }} />
              : <rect x={x - q * 0.8} y={y - q * 0.8} width={q * 1.6} height={q * 1.6} rx={1} style={{ fill: 'var(--chave)' }} transform={`rotate(45 ${x} ${y})`} />}
            {!mini && <text x={x} y={y - q - 7} textAnchor="middle" {...texto} style={{ fill: 'var(--mut)', stroke: 'var(--surface)' }} fontSize={11.5} fontFamily="JetBrains Mono,monospace">{n.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function LegendaCaso() {
  return (
    <div className="leg">
      <span><i style={{ background: 'var(--amber)' }} />Este caso</span>
      <span><i style={{ background: 'var(--blue)' }} />{CLIENTE.nome}</span>
      <span><i style={{ background: 'var(--grey)' }} />Outra instituição</span>
      <span><i style={{ background: 'var(--amber)', borderRadius: 2 }} />Telefone</span>
      <span><i style={{ background: 'var(--chave)', borderRadius: 1 }} />Chave</span>
      <span>- - - roteiro (IA)</span>
    </div>
  )
}
