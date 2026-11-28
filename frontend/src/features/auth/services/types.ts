export type AuthErrorCode =
  | 'not_configured'
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'email_in_use'
  | 'weak_password'
  | 'rate_limited'
  | 'network'
  | 'unknown';

export interface AuthError {
  code: AuthErrorCode;
  /** Detalhe técnico para logs/depuração. Nunca exibido diretamente ao usuário. */
  detail?: string;
}

export type AuthResult<T = void> = { ok: true; data: T } | { ok: false; error: AuthError };

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput {
  fullName: string;
  email: string;
  organization: string;
  password: string;
}

export interface SignUpData {
  /** true quando o provedor exige confirmação por e-mail antes do primeiro acesso. */
  needsEmailConfirmation: boolean;
}

export interface AuthSession {
  userId: string;
  isPasswordRecovery: boolean;
}

/**
 * Contrato único da autenticação. As telas dependem só desta interface;
 * para integrar um provedor real (ex.: Supabase Auth), crie uma implementação
 * e passe-a ao <AuthServiceProvider> em main.tsx.
 *
 * Regras para implementações:
 * - Nunca lançar exceção: falhas viram `{ ok: false, error }` (a UI também se protege).
 * - Não revelar se um e-mail já tem conta. No cadastro, e-mail existente deve
 *   responder como sucesso com `needsEmailConfirmation: true` (é o que o Supabase
 *   faz com confirmação de e-mail ativa: `user.identities` vem vazio, sem erro).
 *   `email_in_use` existe só para provedores que não permitem esse comportamento.
 * - Supabase: `needsEmailConfirmation = !data.session` no signUp; o erro
 *   "Email not confirmed" do signIn vira `email_not_confirmed`.
 */
export interface AuthService {
  readonly isConfigured: boolean;
  signIn(input: SignInInput): Promise<AuthResult>;
  signUp(input: SignUpInput): Promise<AuthResult<SignUpData>>;
  requestPasswordReset(email: string): Promise<AuthResult>;
  updatePassword(password: string): Promise<AuthResult>;
  getSession(): Promise<AuthResult<AuthSession | null>>;
  onAuthStateChange(listener: (session: AuthSession | null) => void): () => void;
  signOut(): Promise<AuthResult>;
}
