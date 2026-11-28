import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { notConfiguredAuthService } from './notConfiguredAuthService';
import type { AuthService, AuthSession } from './types';

const AuthServiceContext = createContext<AuthService>(notConfiguredAuthService);
const AuthSessionContext = createContext<AuthSession | null | undefined>(null);

export function AuthServiceProvider({
  service,
  children,
}: {
  service: AuthService;
  children: ReactNode;
}) {
  const [snapshot, setSnapshot] = useState<{ service: AuthService; session: AuthSession | null }>();

  useEffect(() => {
    if (!service.isConfigured) return;
    let active = true;
    let receivedEvent = false;
    const unsubscribe = service.onAuthStateChange((session) => {
      receivedEvent = true;
      setSnapshot({ service, session });
    });
    void service.getSession().then((result) => {
      if (active && !receivedEvent) setSnapshot({ service, session: result.ok ? result.data : null });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [service]);

  const session = service.isConfigured
    ? snapshot?.service === service ? snapshot.session : undefined
    : null;

  return (
    <AuthServiceContext.Provider value={service}>
      <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>
    </AuthServiceContext.Provider>
  );
}

export function useAuthService(): AuthService {
  return useContext(AuthServiceContext);
}

export function useAuthSession() {
  return useContext(AuthSessionContext);
}
