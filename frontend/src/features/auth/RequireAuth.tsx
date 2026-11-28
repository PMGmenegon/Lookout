import { Navigate, Outlet } from 'react-router-dom';
import { useAuthService, useAuthSession } from './services/AuthServiceContext';

export function RequireAuth() {
  const { isConfigured } = useAuthService();
  const session = useAuthSession();

  if (!isConfigured || session) return <Outlet />;
  if (session === undefined) return <p role="status">Verificando sessão…</p>;
  return <Navigate to="/login" replace />;
}
