import { Navigate, Route, Routes } from 'react-router-dom';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { SignupPage } from './features/auth/pages/SignupPage';
import { AppShell } from './features/lookout/AppShell';
import { CaixaPage } from './features/lookout/pages/CaixaPage';
import { RedePage } from './features/lookout/pages/RedePage';
import { AcoesPage } from './features/lookout/pages/AcoesPage';

// Área do analista em /app (ESPECIFICACAO §9.1: sem login, cliente vem de VITE_CLIENTE_ID).
// As rotas de autenticação/landing são de outra frente e ficam como estavam.
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<SignupPage />} />
      <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
      <Route path="/app" element={<AppShell />}>
        <Route index element={<CaixaPage />} />
        <Route path="rede/:codigo" element={<RedePage />} />
        <Route path="acoes/:codigo" element={<AcoesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
