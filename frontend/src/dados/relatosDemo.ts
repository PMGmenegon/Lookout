import type { PrintEntrada } from '../types/contrato'
import printDemo from './print_demo.png?inline'

/* Relatos do palco (espelho de dados/relatos_demo.json). Todos do cliente logado.
   Entram na caixa de entrada como relatos novos; só viram caso ao clicar em "Estruturar com IA". */
export interface RelatoDemo {
  id: 'maria' | 'joao' | 'ana'
  nome: string
  canal: string
  idade: number
  relato: string
}

export const RELATOS_DEMO: RelatoDemo[] = [
  {
    id: 'maria', nome: 'Maria S.', canal: 'Chat do app', idade: 58,
    relato:
      'oi, me ligaram ontem umas 15h de um numero (83) 99812-0050 dizendo q era da central do meu banco, que meu cartao tava sendo usado numa compra em SP. o moço sabia meu nome e o final do cartao. falou que pra cancelar eu tinha que fazer um pix de seguranca pra uma conta protegida e que depois devolviam. mandei 2 mil pra chave suporte.protecao@exemplo.com. depois ele desligou e nunca mais atendeu',
  },
  {
    id: 'joao', nome: 'João P.', canal: 'E-mail', idade: 63,
    relato:
      'Boa tarde. Hoje de manhã recebi uma ligação do 83 9 9812 0050, a pessoa disse ser do setor de segurança do banco e falou de uma compra suspeita no meu cartão em São Paulo. Pediu pra eu transferir meu saldo pra uma conta segura enquanto bloqueavam o cartão. Fiz um Pix de R$ 3.500,00 pra chave celular (11) 98765-0012. Depois disso o número não atende mais.',
  },
  {
    id: 'ana', nome: 'Ana L.', canal: 'Chat do app', idade: 71,
    relato:
      'uma moça ligou do (83) 98877-0051 falando q era do antifraude do banco. disse q clonaram meu cartao e q tinha uma compra la em sao paulo. pra proteger meu dinheiro eu tinha q passar tudo pra uma conta temporaria q ela mesma me passou, chave aleatoria 7f3c9a2e-0000-4b1d-9e55-000000000051. mandei mil e duzentos reais. agora ninguem atende',
  },
]

export const RELATO_COM_PRINT = {
  id: 'central-com-print',
  nome: 'Relato com print',
  canal: 'Chat do app',
  idade: null,
  relato: 'Ontem, uma falsa central me ligou dizendo que meu cartão tinha sido clonado. Fiz um Pix e deixei os detalhes no print da conversa.',
  prints: [{ mime: 'image/png', dados: printDemo.split(',')[1] }] satisfies PrintEntrada[],
}
