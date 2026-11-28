import { useLayoutEffect } from 'react';
import { ThemeProvider } from './theme/useTheme';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import LandingPage from './features/landing/LandingPage';
import { RequireAuth } from './features/auth/RequireAuth';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { ResetPasswordPage } from './features/auth/pages/ResetPasswordPage';
import { SignupPage } from './features/auth/pages/SignupPage';
import { AppShell } from './features/lookout/AppShell';
import { CaixaPage } from './features/lookout/pages/CaixaPage';
import { RedePage } from './features/lookout/pages/RedePage';
import { AcoesPage } from './features/lookout/pages/AcoesPage';
import { DemoSubmissaoPage } from './features/demo/DemoSubmissaoPage';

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
      <Route path="/redefinir-senha" element={<ResetPasswordPage />} />
      <Route path="/enviar" element={<DemoSubmissaoPage />} />
      <Route element={<RequireAuth />}>
        <Route path="/app" element={<AppShell />}>
          <Route index element={<CaixaPage />} />
          <Route path="rede/:codigo" element={<RedePage />} />
          <Route path="acoes/:codigo" element={<AcoesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ThemeProvider>
  );
}
