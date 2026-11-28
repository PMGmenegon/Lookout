import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  /** Texto exibido durante o carregamento (ex.: "Entrando…"). */
  loadingText?: string;
}

export function Button({ loading = false, loadingText, children, disabled, className, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={['btn', 'btn--primary', className ?? ''].filter(Boolean).join(' ')}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading && <span className="btn__spinner" aria-hidden="true" />}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
