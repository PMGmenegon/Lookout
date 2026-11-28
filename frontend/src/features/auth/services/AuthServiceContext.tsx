import { createContext, useContext, type ReactNode } from 'react';
import { notConfiguredAuthService } from './notConfiguredAuthService';
import type { AuthService } from './types';

const AuthServiceContext = createContext<AuthService>(notConfiguredAuthService);

export function AuthServiceProvider({
  service,
  children,
}: {
  service: AuthService;
  children: ReactNode;
}) {
  return <AuthServiceContext.Provider value={service}>{children}</AuthServiceContext.Provider>;
}

export function useAuthService(): AuthService {
  return useContext(AuthServiceContext);
}
