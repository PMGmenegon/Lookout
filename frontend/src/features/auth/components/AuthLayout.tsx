import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AuthScene } from './AuthScene';
import { AuthTicker } from './AuthTicker';
import { BrandLogo } from '../../../components/BrandLogo';
import { ThemeToggle } from '../../../theme/ThemeToggle';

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
 * Cena em tela cheia (rede de conexões + mini-painéis), barra com a marca,
 * cartão central com o formulário, frase no canto e faixa de eventos.
 * O cartão vem antes da frase no DOM: é o primeiro conteúdo lido e focado.
 */
export function AuthLayout({ pageTitle, title, subtitle, width = 'narrow', children, footer }: AuthLayoutProps) {
  useEffect(() => {
    document.title = `${pageTitle} · Lookout`;
  }, [pageTitle]);

  return (
    <div className="auth">
      <AuthScene />

      <header className="auth__bar">
        <Link className="auth__home" to="/" aria-label="Lookout — página inicial">
          <BrandLogo className="wordmark" />
        </Link>
        <div className="auth__bar-end">
          <ThemeToggle />
          <Link className="auth__back" to="/">
            <span aria-hidden="true">←</span> Voltar ao site
          </Link>
          <span className="auth-demo">
            <span className="auth-demo__full">Ambiente de demonstração</span>
            <span className="auth-demo__short">Demo</span>
            <span className="auth-sr"> · dados fictícios</span>
          </span>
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
        </section>
      </main>

      <AuthTicker />
    </div>
  );
}
