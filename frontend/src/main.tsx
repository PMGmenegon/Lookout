import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { AuthServiceProvider } from './features/auth/services/AuthServiceContext';
import { notConfiguredAuthService } from './features/auth/services/notConfiguredAuthService';
import './styles/tokens.css';
import './styles/global.css';
import './components/ui/ui.css';
import './features/auth/auth.css';

// Troque `notConfiguredAuthService` pela implementação real (ex.: Supabase Auth)
// quando o provedor estiver configurado. Nenhuma tela precisa mudar.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthServiceProvider service={notConfiguredAuthService}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AuthServiceProvider>
  </StrictMode>,
);
