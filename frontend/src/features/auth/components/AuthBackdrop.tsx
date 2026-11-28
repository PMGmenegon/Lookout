import { NetworkGraphic } from './NetworkGraphic';

/**
 * Camada decorativa de fundo (tela inteira, fixa): grade de pontos + grafo de
 * conexões ampliado em baixa opacidade. Puramente visual: aria-hidden e sem
 * eventos de ponteiro.
 */
export function AuthBackdrop() {
  return (
    <div className="auth-backdrop" aria-hidden="true">
      <NetworkGraphic className="auth-backdrop__graph" />
    </div>
  );
}
