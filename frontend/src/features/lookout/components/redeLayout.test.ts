import { describe, expect, it } from 'vitest'
import { apiMock } from '../../../api/mock'
import { montarLayout } from './redeLayout'

describe('layout da rede', () => {
  it('posiciona a rede, ligações e animação sem sobreposição', async () => {
    const rede = await apiMock.obterRede('LK-07')
    const layout = montarLayout(rede)
    expect([0, 1, 2, 3].map((col) => layout.nos.filter((n) => n.col === col).length)).toEqual([6, 24, 7, 2])
    expect(['tel', 'chave', 'inst', 'rot'].map((tipo) => layout.arestas.filter((a) => a.tipo === tipo).length)).toEqual([22, 20, 7, 2])
    const casos = [...rede.casos].sort((a, b) => a.dia - b.dia || a.criado_em.localeCompare(b.criado_em) || a.id.localeCompare(b.id))
    const nos = new Map(layout.nos.map((n) => [n.id, n]))
    casos.forEach((c, i) => {
      const no = nos.get(c.id)!
      if (i) expect(no.atraso).toBeGreaterThan(nos.get(casos[i - 1].id)!.atraso)
      const aresta = layout.arestas.find((a) => a.tipo === 'tel' && a.para === c.id)
      if (aresta) expect(no.atraso).toBeGreaterThan(aresta.atraso)
      else expect(nos.has(c.telefone_id!)).toBe(false)
    })
    layout.nos.filter((n) => n.tipo === 'conta').forEach((n) => {
      expect(n.atraso).toBeGreaterThanOrEqual(Math.min(...layout.arestas.filter((a) => a.tipo === 'chave' && a.para === n.id).map((a) => a.atraso)))
    })
    layout.nos.forEach((a, i) => {
      expect(a.x - a.r).toBeGreaterThanOrEqual(0); expect(a.x + a.r).toBeLessThanOrEqual(layout.w)
      expect(a.y - a.r).toBeGreaterThanOrEqual(0); expect(a.y + a.r).toBeLessThanOrEqual(layout.h)
      layout.nos.slice(i + 1).filter((b) => b.col === a.col).forEach((b) => expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r))
    })
  })

  it('liga todos os casos quando todos os indicadores estão disponíveis', async () => {
    const rede = await apiMock.obterRede('LK-07')
    const ids = new Set(rede.indicadores.map((i) => i.id))
    const faltantes = rede.casos.flatMap((c) => [
      c.telefone_id && !ids.has(c.telefone_id) ? { id: c.telefone_id, tipo: 'telefone' as const } : null,
      c.chave_id && !ids.has(c.chave_id) ? { id: c.chave_id, tipo: 'chave_pix' as const } : null,
    ]).filter((i): i is NonNullable<typeof i> => i !== null)
    expect(faltantes.filter((i) => i.tipo === 'telefone')).toHaveLength(2)
    expect(faltantes.filter((i) => i.tipo === 'chave_pix')).toHaveLength(4)
    const layout = montarLayout({ ...rede, indicadores: [...rede.indicadores,
      ...faltantes.map((i) => ({ ...i, rotulo: '****', conta_propria: false, contido: false }))] })
    expect([0, 1, 2, 3].map((col) => layout.nos.filter((n) => n.col === col).length)).toEqual([8, 24, 11, 2])
    expect(['tel', 'chave', 'inst', 'rot'].map((tipo) => layout.arestas.filter((a) => a.tipo === tipo).length)).toEqual([24, 24, 11, 2])
  })

  it('inclui caso isolado sem telefone, chave nem roteiro', async () => {
    const rede = await apiMock.obterRede('LK-07')
    const isolado = { ...rede.casos[0], id: 'isolado', telefone_id: null, chave_id: null }
    const layout = montarLayout({ ...rede, casos: [...rede.casos, isolado] })
    expect(layout.nos.find((n) => n.id === 'isolado')?.col).toBe(1)
    expect(layout.arestas.some((a) => a.de === 'isolado' || a.para === 'isolado')).toBe(false)
  })
})
