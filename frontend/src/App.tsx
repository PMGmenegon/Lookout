import { useLayoutEffect } from 'react';
import { ThemeProvider } from './theme/useTheme';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import LandingPage from './features/landing/LandingPage';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { SignupPage } from './features/auth/pages/SignupPage';
import { AppShell } from './features/lookout/AppShell';
import { CaixaPage } from './features/lookout/pages/CaixaPage';
import { RedePage } from './features/lookout/pages/RedePage';
import { AcoesPage } from './features/lookout/pages/AcoesPage';

// /app = área do analista (ESPECIFICACAO §9.1: sem login, cliente vem de VITE_CLIENTE_ID).
export function App() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <ThemeProvider>
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<SignupPage />} />
      <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
      {/* Tela da demo: área do analista (caixa de entrada, rede 3D, ações). */}
      <Route path="/app" element={<AppShell />}>
        <Route index element={<CaixaPage />} />
        <Route path="rede/:codigo" element={<RedePage />} />
        <Route path="acoes/:codigo" element={<AcoesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ThemeProvider>
  );
}
