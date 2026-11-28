import { NetworkGraphic } from './NetworkGraphic';

export const CAPABILITIES = ['Ficha unificada de casos', 'Extração assistida por IA', 'Rastreio de vínculos'];

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={['wordmark', className ?? ''].filter(Boolean).join(' ')}>
      Lookout<span className="wordmark__dot" aria-hidden="true">.</span>
    </span>
  );
}

export function BrandPanel() {
  return (
    <aside className="auth-brand" aria-label="Lookout">
      <div className="auth-brand__top">
        <Wordmark />
        <p className="auth-brand__overline">Financial Security Intelligence</p>
      </div>

      <div className="auth-brand__copy">
        <p className="auth-brand__headline" lang="en">
          Fraud intelligence starts here.
        </p>
        <p className="auth-brand__text">
          Transforme informações dispersas em inteligência acionável para proteger o ecossistema financeiro.
        </p>
      </div>

      <NetworkGraphic className="auth-brand__graphic" />

      <ul className="auth-brand__chips" aria-label="Recursos da plataforma">
        {CAPABILITIES.map((c) => (
          <li key={c} className="chip">
            {c}
          </li>
        ))}
      </ul>
    </aside>
  );
}
