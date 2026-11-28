import { useMemo, useState } from 'react'
import type { Rede } from '../../../types/contrato'
import { brl, CLIENTE, ddmm, TIPO } from '../../../lib/formatos'
import { ICONE, montarLayout, type NoMapa } from './redeLayout'

function rotulo(n: NoMapa) {
  if (n.tipo === 'inst') return n.nome!
  if (n.tipo === 'caso') {
    const c = n.caso!
    return `Vítima · ${c.proprio ? c.nome_vitima ?? CLIENTE.nome : 'Outra instituição'} · ${ddmm(c.dia)} · ${TIPO[c.tipologia]}${c.proprio && c.valor != null ? ' · ' + brl(c.valor) : ''}`
  }
  return `${n.tipo === 'tel' ? 'Golpista' : n.ind!.conta_propria ? 'Conta laranja no ' + CLIENTE.nome : 'Conta recebedora'} · ${n.ind!.rotulo}`
}

function cor(n: NoMapa) {
  if (n.tipo === 'inst') return n.proprio ? 'var(--blue)' : 'var(--grey)'
  if (n.tipo === 'caso') return n.raiz ? 'var(--amber)' : n.proprio ? 'var(--blue)' : 'var(--grey)'
  if (n.ind?.contido) return 'var(--ok)'
  return n.tipo === 'tel' ? 'var(--amber)' : n.ind?.conta_propria ? 'var(--red)' : 'var(--chave)'
}

export function MapaRede({ rede, sel, onSelecionar, rodada }: { rede: Rede; sel: string | null; onSelecionar: (id: string | null) => void; rodada: number }) {
  const layout = useMemo(() => montarLayout(rede), [rede])
  const [hover, setHover] = useState<string | null>(null)
  const foco = hover ?? sel
  const vizinhos = new Set(foco ? [foco] : [])
  layout.arestas.forEach((a) => { if (a.de === foco) vizinhos.add(a.para); if (a.para === foco) vizinhos.add(a.de) })
  const porId = new Map(layout.nos.map((n) => [n.id, n]))
  return (
    <svg key={rodada} className={`nn ${foco ? 'foco' : ''}`} viewBox={`0 0 ${layout.w} ${layout.h}`}
      preserveAspectRatio="xMidYMid meet" role="img" aria-label="Mapa da rede">
      <rect width={layout.w} height={layout.h} fill="transparent" onClick={() => onSelecionar(null)} />
      {layout.colunas.map((c) => <text key={c.titulo} x={c.x} y={28} textAnchor="middle" className="nn-h">{c.titulo}</text>)}
      {layout.arestas.map((a) => {
        const on = a.de === foco || a.para === foco
        const stroke = a.tipo === 'tel' ? 'var(--amber)' : a.tipo === 'rot' ? 'var(--blue)'
          : a.tipo === 'chave' && porId.get(a.para)?.ind?.conta_propria ? 'var(--red)' : 'var(--mut2)'
        return <path key={a.id} className={`nn-e nn-e-${a.tipo} ${on ? 'on' : ''}`} d={a.d} pathLength={1}
          stroke={stroke} style={{ animationDelay: `${a.atraso}ms` }} />
      })}
      {layout.nos.map((n) => {
        const icone = n.tipo === 'caso' ? ICONE.vitima : n.tipo === 'tel' ? ICONE.golpista : n.tipo === 'inst' ? ICONE.banco : ICONE.laranja
        const s = n.r * 1.2 / 24, on = !foco || vizinhos.has(n.id), selecionado = n.id === sel
        return (
          <g key={n.id} className="nn-n" style={{ animationDelay: `${n.atraso}ms` }} tabIndex={0} role="button" aria-label={rotulo(n)}
            onClick={() => onSelecionar(n.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelecionar(n.id) } }}
            onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)}>
            <title>{rotulo(n)}</title>
            <g className={`nn-c ${on ? 'on' : ''}`}>
              {n.raiz && <circle className="nn-halo" cx={n.x} cy={n.y} r={n.r + 7} fill="var(--amber)" opacity=".2" />}
              {n.tipo === 'caso'
                ? <circle className="nn-shape" cx={n.x} cy={n.y} r={n.r} fill={cor(n)} stroke={selecionado ? 'var(--ink)' : 'none'} strokeWidth={2} />
                : <rect className="nn-shape" x={n.x - n.r} y={n.y - n.r} width={n.r * 2} height={n.r * 2} rx={n.r * .35}
                  fill={cor(n)} stroke={selecionado ? 'var(--ink)' : 'none'} strokeWidth={2} />}
              <path d={icone} fill="#fff" transform={`translate(${n.x - 12 * s} ${n.y - 12 * s}) scale(${s})`} />
              {n.raiz && <text className="nn-label" x={n.x + n.r + 10} y={n.y + 4}>Caso de hoje</text>}
              {n.tipo === 'inst' && <text className="nn-label" x={n.x} y={n.y + n.r + 17} textAnchor="middle">{n.nome}</text>}
            </g>
          </g>
        )
      })}
    </svg>
  )
}
