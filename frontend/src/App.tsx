import { Navigate, Route, Routes } from 'react-router-dom';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { SignupPage } from './features/auth/pages/SignupPage';
import { AppShell } from './features/lookout/AppShell';
import { CaixaPage } from './features/lookout/pages/CaixaPage';
import { RedePage } from './features/lookout/pages/RedePage';
import { AcoesPage } from './features/lookout/pages/AcoesPage';

// A área do analista abre direto em /app: a autenticação ainda não tem provedor configurado
// (ESPECIFICACAO §9.1: "Sem login, cliente vem de VITE_CLIENTE_ID"). As telas de login seguem em /login.
export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/app" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/cadastro" element={<SignupPage />} />
      <Route path="/recuperar-senha" element={<ForgotPasswordPage />} />
      <Route path="/app" element={<AppShell />}>
        <Route index element={<CaixaPage />} />
        <Route path="rede/:codigo" element={<RedePage />} />
        <Route path="acoes/:codigo" element={<AcoesPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
