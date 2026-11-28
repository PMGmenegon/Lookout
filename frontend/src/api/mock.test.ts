import { describe, expect, it } from 'vitest'
import { apiMock } from './mock'
import { ErroApi } from './tipos'
import { CLIENTE } from '../lib/formatos'

const RELATO = 'me ligaram do (83) 99812-0050 dizendo que eram da central do banco, fiz um pix de 2 mil'
const PRINT = { mime: 'image/png' as const, dados: 'iVBORw0KGgo=' }

describe('prints no mock da API', () => {
  it('guarda os prints enviados com o relato e devolve em anexosCaso', async () => {
    const d = await apiMock.criarCaso({ cliente_id: CLIENTE.id, relato: RELATO, prints: [PRINT, PRINT] })
    expect(await apiMock.anexosCaso(d.caso_id)).toEqual([{ ordem: 1, ...PRINT }, { ordem: 2, ...PRINT }])
  }, 10000)

  it('caso sem print não tem anexos, e caso inexistente responde 404', async () => {
    const d = await apiMock.criarCaso({ cliente_id: CLIENTE.id, relato: RELATO })
    expect(await apiMock.anexosCaso(d.caso_id)).toEqual([])
    await expect(apiMock.anexosCaso('nao-existe')).rejects.toMatchObject({ status: 404 })
  }, 10000)

  it('no modo simulado, print sem texto pede o relato', async () => {
    const erro = await apiMock.criarCaso({ cliente_id: CLIENTE.id, relato: '', prints: [PRINT] }).catch((e) => e)
    expect(erro).toBeInstanceOf(ErroApi)
    expect(erro.status).toBe(422)
  })

  it('reiniciar a demo apaga os prints guardados', async () => {
    const d = await apiMock.criarCaso({ cliente_id: CLIENTE.id, relato: RELATO, prints: [PRINT] })
    await apiMock.resetDemo()
    const depois = await apiMock.anexosCaso(d.caso_id).catch(() => [])
    expect(depois).toEqual([])
  }, 10000)
})
