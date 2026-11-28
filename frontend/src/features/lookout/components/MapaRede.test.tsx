// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { apiMock } from '../../../api/mock'
import { MapaRede } from './MapaRede'

afterEach(cleanup)

it('permite selecionar por teclado e só remonta o SVG ao rever a montagem', async () => {
  const rede = await apiMock.obterRede('LK-07')
  const selecionar = vi.fn()
  const { container, rerender } = render(<MapaRede rede={rede} sel={null} onSelecionar={selecionar} rodada={0} />)
  const svg = container.querySelector('svg')!
  const no = container.querySelector<SVGGElement>('.nn-n')!
  expect(no.getAttribute('tabindex')).toBe('0')
  fireEvent.keyDown(no, { key: 'Enter' })
  expect(selecionar).toHaveBeenCalledOnce()
  fireEvent.mouseEnter(no)
  expect(svg.classList.contains('foco')).toBe(true)
  fireEvent.mouseLeave(no)
  expect(svg.classList.contains('foco')).toBe(false)
  fireEvent.click(svg.querySelector('rect')!)
  expect(selecionar).toHaveBeenLastCalledWith(null)
  rerender(<MapaRede rede={{ ...rede }} sel={null} onSelecionar={selecionar} rodada={0} />)
  expect(container.querySelector('svg')).toBe(svg)
  rerender(<MapaRede rede={rede} sel={null} onSelecionar={selecionar} rodada={1} />)
  expect(container.querySelector('svg')).not.toBe(svg)
})
