import type { AuthErrorCode } from './types';

export type AuthAction = 'signIn' | 'signUp' | 'reset' | 'signOut';

const NOT_CONFIGURED =
  'A autenticação ainda não está configurada neste ambiente. Nenhum dado foi enviado.';
const NETWORK = 'Não foi possível conectar. Verifique sua conexão e tente novamente.';
const RATE_LIMITED = 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
const UNKNOWN = 'Algo deu errado do nosso lado. Tente novamente em instantes.';

/**
 * Mensagens exibidas ao usuário. Login e cadastro usam textos genéricos
 * para não revelar se um e-mail já possui conta.
 */
export function authErrorMessage(code: AuthErrorCode, action: AuthAction): string {
  switch (code) {
    case 'not_configured':
      return NOT_CONFIGURED;
    case 'network':
      return NETWORK;
    case 'rate_limited':
      return RATE_LIMITED;
    case 'invalid_credentials':
      return 'E-mail ou senha incorretos. Verifique os dados e tente novamente.';
    case 'email_not_confirmed':
      return 'Confirme seu e-mail pelo link que enviamos antes de acessar a plataforma.';
    case 'email_in_use':
      return 'Não foi possível concluir o cadastro. Revise os dados ou, se já tiver acesso, entre ou recupere sua senha.';
    case 'weak_password':
      return 'Escolha uma senha mais forte: combine letras, números e símbolos.';
    case 'unknown':
      return action === 'signIn'
        ? 'Não foi possível entrar agora. Tente novamente em instantes.'
        : UNKNOWN;
  }
}
