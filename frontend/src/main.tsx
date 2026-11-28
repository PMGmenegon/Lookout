import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { createClient } from '@supabase/supabase-js';
import { App } from './App';
import { AuthServiceProvider } from './features/auth/services/AuthServiceContext';
import { notConfiguredAuthService } from './features/auth/services/notConfiguredAuthService';
import { createSupabaseAuthService } from './features/auth/services/supabaseAuthService';
import './styles/tokens.css';
import './styles/global.css';
import './components/ui/ui.css';
import './features/auth/auth.css';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const authService = url && key
  ? createSupabaseAuthService(createClient(url, key))
  : notConfiguredAuthService;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthServiceProvider service={authService}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AuthServiceProvider>
  </StrictMode>,
);
