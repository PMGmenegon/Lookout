import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AuthErrorCode, AuthResult, AuthService, AuthSession } from './types';

function failure(error: unknown): AuthResult<never> {
  const { code, name, status } = (error ?? {}) as { code?: string; name?: string; status?: number };
  let mapped: AuthErrorCode;
  if (status === 429 || (typeof code === 'string' && code.startsWith('over_') && code.endsWith('_rate_limit')))
    mapped = 'rate_limited';
  else if (code === 'invalid_credentials') mapped = 'invalid_credentials';
  else if (code === 'email_not_confirmed') mapped = 'email_not_confirmed';
  else if (code === 'email_exists' || code === 'user_already_exists') mapped = 'email_in_use';
  else if (code === 'weak_password' || name === 'AuthWeakPasswordError') mapped = 'weak_password';
  else if (name === 'AuthRetryableFetchError' || name === 'TypeError') mapped = 'network';
  else mapped = 'unknown';
  return { ok: false, error: { code: mapped } };
}

async function attempt<T>(action: () => Promise<AuthResult<T>>): Promise<AuthResult<T>> {
  try {
    return await action();
  } catch (error) {
    return failure(error);
  }
}

export function createSupabaseAuthService({ auth }: Pick<SupabaseClient, 'auth'>): AuthService {
  const listeners = new Set<(session: AuthSession | null) => void>();
  let recoveryUserId: string | undefined;
  const sessionState = (session: Session | null): AuthSession | null => session && ({
    userId: session.user.id,
    isPasswordRecovery: session.user.id === recoveryUserId,
  });

  // Registra antes de montar o React para não perder o evento do link de recuperação.
  auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recoveryUserId = session?.user.id;
    else if (event === 'USER_UPDATED' || session?.user.id !== recoveryUserId) recoveryUserId = undefined;
    for (const listener of listeners) listener(sessionState(session));
  });

  return {
    isConfigured: true,
    signIn: (input) => attempt(async () => {
      const { error } = await auth.signInWithPassword(input);
      return error ? failure(error) : { ok: true, data: undefined };
    }),
    signUp: ({ email, password, fullName, organization }) => attempt(async () => {
      const { data, error } = await auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName, organization },
          emailRedirectTo: window.location.origin,
        },
      });
      return error ? failure(error) : { ok: true, data: { needsEmailConfirmation: !data.session } };
    }),
    requestPasswordReset: (email) => attempt(async () => {
      const { error } = await auth.resetPasswordForEmail(email, {
        redirectTo: new URL('/redefinir-senha', window.location.origin).href,
      });
      return error ? failure(error) : { ok: true, data: undefined };
    }),
    updatePassword: (password) => attempt(async () => {
      const { error } = await auth.updateUser({ password });
      return error ? failure(error) : { ok: true, data: undefined };
    }),
    getSession: () => attempt(async () => {
      const { data, error } = await auth.getSession();
      return error ? failure(error) : { ok: true, data: sessionState(data.session) };
    }),
    onAuthStateChange: (listener) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    signOut: () => attempt(async () => {
      const { error } = await auth.signOut({ scope: 'local' });
      return error ? failure(error) : { ok: true, data: undefined };
    }),
  };
}
