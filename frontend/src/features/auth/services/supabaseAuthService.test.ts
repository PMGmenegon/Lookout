// @vitest-environment jsdom
import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createSupabaseAuthService } from './supabaseAuthService';

const session = { user: { id: 'analyst' } } as Session;

function setup() {
  let notify!: (event: AuthChangeEvent, session: Session | null) => void;
  const auth = {
    onAuthStateChange: vi.fn((callback: typeof notify) => { notify = callback; }),
    signInWithPassword: vi.fn().mockResolvedValue({ error: null }),
    signUp: vi.fn(),
    resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
    updateUser: vi.fn().mockResolvedValue({ error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };
  const service = createSupabaseAuthService({ auth } as unknown as Pick<SupabaseClient, 'auth'>);
  return { auth, service, notify };
}

const credentials = { email: 'analista@example.com', password: 'SenhaForte1!' };

describe('Supabase Auth', () => {
  it('encaminha as credenciais de login', async () => {
    const { auth, service } = setup();
    expect(await service.signIn(credentials)).toEqual({ ok: true, data: undefined });
    expect(auth.signInWithPassword).toHaveBeenCalledWith(credentials);
  });

  it.each([
    { returnedSession: session, expected: false },
    { returnedSession: null, expected: true },
  ])('envia os metadados de cadastro e indica confirmação: $expected', async ({ returnedSession, expected }) => {
    const { auth, service } = setup();
    auth.signUp.mockResolvedValue({ data: { session: returnedSession }, error: null });
    expect(await service.signUp({
      ...credentials, fullName: 'Ana Ribeiro', organization: 'Lookout',
    })).toEqual({ ok: true, data: { needsEmailConfirmation: expected } });
    expect(auth.signUp).toHaveBeenCalledWith({
      ...credentials,
      options: {
        data: { full_name: 'Ana Ribeiro', organization: 'Lookout' },
        emailRedirectTo: window.location.origin,
      },
    });
  });

  it.each([
    [{ code: 'invalid_credentials' }, 'invalid_credentials'],
    [{ code: 'email_not_confirmed' }, 'email_not_confirmed'],
    [{ code: 'user_already_exists' }, 'email_in_use'],
    [{ code: 'weak_password' }, 'weak_password'],
    [{ code: 'over_email_send_rate_limit' }, 'rate_limited'],
    [{ status: 429 }, 'rate_limited'],
    [{ name: 'AuthRetryableFetchError' }, 'network'],
    [{ code: 'unexpected_failure' }, 'unknown'],
  ])('mapeia %o como %s', async (error, code) => {
    const { auth, service } = setup();
    auth.signInWithPassword.mockResolvedValue({ error });
    expect(await service.signIn(credentials)).toEqual({ ok: false, error: { code } });
  });

  it('retorna falha de rede quando o SDK rejeita uma chamada', async () => {
    const { auth, service } = setup();
    auth.getSession.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await service.getSession()).toEqual({ ok: false, error: { code: 'network' } });
  });

  it('envia o link de recuperação e atualiza a senha', async () => {
    const { auth, service } = setup();
    expect(await service.requestPasswordReset(credentials.email)).toEqual({ ok: true, data: undefined });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(credentials.email, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    });
    expect(await service.updatePassword('OutraSenhaForte1!')).toEqual({ ok: true, data: undefined });
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'OutraSenhaForte1!' });
  });

  it('recupera a sessão e acompanha recuperação, atualização e saída', async () => {
    const { auth, service, notify } = setup();
    notify('PASSWORD_RECOVERY', session);
    expect(await service.getSession()).toEqual({
      ok: true, data: { userId: 'analyst', isPasswordRecovery: true },
    });

    const listener = vi.fn();
    const unsubscribe = service.onAuthStateChange(listener);
    notify('USER_UPDATED', session);
    expect(listener).toHaveBeenLastCalledWith({ userId: 'analyst', isPasswordRecovery: false });

    expect(await service.signOut()).toEqual({ ok: true, data: undefined });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    notify('SIGNED_OUT', null);
    expect(listener).toHaveBeenLastCalledWith(null);
    unsubscribe();
    notify('SIGNED_IN', session);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
