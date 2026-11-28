/* §0–§2 do protótipo: configuração, rótulos e formatos. */
import type { Canal, ClienteId, Motivo, TipoChave, Tipologia } from '../types/contrato'

// import.meta.env só existe no Vite; scripts em Node (scripts/exportar-dados.ts) caem no padrão.
const env = (import.meta as { env?: Record<string, string | undefined> }).env ?? {}
export const CLIENTE: { id: ClienteId; nome: string } = {
  id: (env.VITE_CLIENTE_ID as ClienteId) || 'citibank',
  nome: env.VITE_CLIENTE_NOME || 'Citibank',
}
export const ANALISTA = 'Ana Ribeiro'
export const DIAS = 19 // dia 0 = 18 dias atrás · dia 18 = hoje

export const CANAL: Record<Canal, string> = {
  ligacao: 'Ligação', whatsapp: 'WhatsApp', sms: 'SMS', email: 'E-mail',
  rede_social: 'Rede social', outro: 'Outro', desconhecido: 'Desconhecido',
}
export const TIPO: Record<Tipologia, string> = {
  falsa_central: 'Falsa central', falso_parente: 'Falso parente', falso_emprego: 'Falso emprego',
  falsa_venda: 'Falsa venda', falso_investimento: 'Falso investimento', outro: 'Outro',
}
export const TCHAVE: Record<TipoChave, string> = {
  cpf: 'CPF', cnpj: 'CNPJ', email: 'E-mail', telefone: 'Celular', aleatoria: 'Aleatória',
  conta: 'Conta no cliente', desconhecida: '—',
}
export const MOTIVO: Record<Motivo, string> = {
  telefone: 'mesmo telefone', chave_pix: 'mesma chave Pix', roteiro: 'roteiro parecido',
}

export const brl = (v: number | null | undefined) =>
  v == null
    ? null
    : v.toLocaleString('pt-BR', {
        style: 'currency', currency: 'BRL',
        minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: v % 1 ? 2 : 0,
      })
export const brlK = (v: number) =>
  v >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : brl(v)!

export const fone = (e: string | null) => {
  if (!e) return null
  const d = e.replace(/\D/g, '')
  return `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, -4)}-${d.slice(-4)}`
}
export const mascFone = (e: string) => {
  const d = e.replace(/\D/g, '')
  return `+${d.slice(0, 2)} ${d.slice(2, 4)} ${d[4]}****-${d.slice(-4)}`
}
export const mascChave = (k: string) =>
  k.startsWith('conta:') ? 'Ag 0001 · ****' + k.slice(-4)
    : k.includes('@') ? k.slice(0, 3) + '***@' + k.split('@')[1]
      : k.startsWith('+') ? mascFone(k)
        : '****' + k.slice(-4)

const hojeZero = () => new Date(new Date().setHours(0, 0, 0, 0))
export const dataDia = (d: number) => {
  const x = new Date()
  x.setDate(x.getDate() - (DIAS - 1 - d))
  return x
}
export const hora = (s: string) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
export const ddmm = (d: number) =>
  d === DIAS - 1 ? 'hoje' : dataDia(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
export const quando = (s: string) => {
  const x = new Date(s)
  const dd = Math.round((hojeZero().getTime() - new Date(x).setHours(0, 0, 0, 0)) / 864e5)
  return dd <= 0 ? hora(s) : dd === 1 ? 'ontem' : x.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}
export const dataHora = (s: string | null) =>
  s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' ·') : null

export const somaValor = (a: { valor: number | null }[]) => a.reduce((s, c) => s + (c.valor || 0), 0)
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
