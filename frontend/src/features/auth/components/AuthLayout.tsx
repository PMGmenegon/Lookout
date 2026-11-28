import { useEffect, type ReactNode } from 'react';
import { BrandPanel, CAPABILITIES } from './BrandPanel';

interface AuthLayoutProps {
  /** Título da aba do navegador. */
  pageTitle: string;
  title: string;
  subtitle: string;
  /** Largura máxima do formulário: login usa a estreita, cadastro a larga. */
  width?: 'narrow' | 'wide';
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ pageTitle, title, subtitle, width = 'narrow', children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = `${pageTitle} · Lookout`;
  }, [pageTitle]);

  return (
    <div className="auth">
      <BrandPanel />
      <main className="auth__main">
        <div className={`auth__content auth__content--${width}`}>
          <header className="auth__header">
            <h1 className="auth__title">{title}</h1>
            <p className="auth__subtitle">{subtitle}</p>
          </header>
          {children}
          {footer && <div className="auth__footer">{footer}</div>}
        </div>
        <ul className="auth__capabilities" aria-label="Recursos da plataforma">
          {CAPABILITIES.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </main>
    </div>
  );
}
