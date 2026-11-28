import type { AuthResult, AuthService } from './types';

const notConfigured = async (): Promise<AuthResult<never>> => ({
  ok: false,
  error: { code: 'not_configured', detail: 'Nenhum provedor de autenticação foi configurado.' },
});

/**
 * Implementação padrão enquanto não há provedor de autenticação configurado.
 * Não simula sucesso: toda chamada retorna o erro `not_configured`
 * e nenhum dado sai do navegador.
 */
export const notConfiguredAuthService: AuthService = {
  isConfigured: false,
  signIn: notConfigured,
  signUp: notConfigured,
  requestPasswordReset: notConfigured,
  updatePassword: notConfigured,
  getSession: notConfigured,
  onAuthStateChange: () => () => {},
  signOut: notConfigured,
};
