import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AuthBackdrop } from './AuthBackdrop';
import { InsightPanels } from './InsightPanels';
import { Wordmark } from './Wordmark';

interface AuthLayoutProps {
  /** Título da aba do navegador. */
  pageTitle: string;
  title: string;
  subtitle: string;
  /** Largura do cartão: login usa a estreita (400px), cadastro a larga (440px). */
  width?: 'narrow' | 'wide';
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Fundo único em tela cheia (grafo + grade), barra com a marca, cartão central
 * com o formulário e, no desktop, a frase e os mini-painéis ao lado.
 * O cartão vem antes da frase no DOM: é o primeiro conteúdo lido e focado.
 */
export function AuthLayout({ pageTitle, title, subtitle, width = 'narrow', children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = `${pageTitle} · Lookout`;
  }, [pageTitle]);

  return (
    <div className="auth">
      <AuthBackdrop />

      <header className="auth__bar">
        <Link className="auth__home" to="/" aria-label="Lookout — página inicial">
          <Wordmark />
        </Link>
        <div className="auth__bar-end">
          <Link className="auth__back" to="/">
            <span aria-hidden="true">←</span> Voltar ao site
          </Link>
          <span className="auth__badge" lang="en">
            Financial Security Intelligence
          </span>
        </div>
      </header>

      <main className="auth__main">
        <div className={`auth__card auth__card--${width}`}>
          <div className="auth__header">
            <h1 className="auth__title">{title}</h1>
            <p className="auth__subtitle">{subtitle}</p>
          </div>
          {children}
          {footer && <div className="auth__footer">{footer}</div>}
        </div>

        <section className="auth__aside" aria-label="Sobre o Lookout">
          <p className="auth__pitch" lang="en">
            Fraud intelligence starts here<span className="auth__pitch-dot">.</span>
          </p>
          <p className="auth__pitch-text">
            Transforme informações dispersas em inteligência acionável para proteger o ecossistema financeiro.
          </p>
          <InsightPanels />
        </section>
      </main>

      <footer className="auth__legal">Ambiente de demonstração · dados fictícios</footer>
    </div>
  );
}
