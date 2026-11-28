// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ErroApi } from '../../api'
import { DemoSubmissaoPage } from './DemoSubmissaoPage'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const abrir = () => render(<MemoryRouter><DemoSubmissaoPage /></MemoryRouter>)

describe('página pública /enviar', () => {
  it('começa com o botão desabilitado e habilita com 20 caracteres', async () => {
    abrir()
    const botao = screen.getByRole('button', { name: 'Estruturar com IA' })
    expect(botao).toHaveProperty('disabled', true)
    await userEvent.type(screen.getByLabelText('Relato da vítima'), 'um relato com mais de vinte caracteres')
    expect(botao).toHaveProperty('disabled', false)
    expect(screen.getByText(/38 caracteres/)).toBeTruthy()
  })

  it('relato de exemplo preenche o formulário e a ficha aparece no modo simulado', async () => {
    abrir()
    await userEvent.click(screen.getByRole('button', { name: /Maria S\./ }))
    expect((screen.getByLabelText('Relato da vítima') as HTMLTextAreaElement).value).toContain('(83) 99812-0050')
    await userEvent.click(screen.getByRole('button', { name: 'Estruturar com IA' }))
    expect(await screen.findByRole('heading', { name: 'Ficha extraída' }, { timeout: 6000 })).toBeTruthy()
    expect(screen.getAllByText('Falsa central').length).toBeGreaterThan(0)
    expect(screen.getByText('+55 83 99812-0050')).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Confiança em Telefone' })).toBeTruthy()
    expect(screen.getByText(/com casos anteriores/)).toBeTruthy()
    expect(screen.getByText('Rede LK-07')).toBeTruthy()
    expect(screen.getAllByText('outra instituição').length).toBeGreaterThan(0)
    await userEvent.click(screen.getByRole('button', { name: 'Enviar outro relato' }))
    expect((screen.getByLabelText('Relato da vítima') as HTMLTextAreaElement).value).toBe('')
  }, 15000)

  it('erro da API aparece na página, com botão para tentar de novo', async () => {
    const criar = vi.spyOn(api, 'criarCaso').mockRejectedValue(new ErroApi('A IA demorou para responder. Tente de novo.', 503))
    abrir()
    await userEvent.type(screen.getByLabelText('Relato da vítima'), 'um relato com mais de vinte caracteres')
    await userEvent.click(screen.getByRole('button', { name: 'Estruturar com IA' }))
    expect((await screen.findByRole('alert')).textContent).toContain('A IA demorou para responder')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(criar).toHaveBeenCalledTimes(2)
  })
})
