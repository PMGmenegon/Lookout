import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { AlertIcon, CheckIcon, InfoIcon } from './icons';

type Variant = 'error' | 'success' | 'info';

const ICONS: Record<Variant, () => ReactElement> = {
  error: AlertIcon,
  success: CheckIcon,
  info: InfoIcon,
};

interface FormMessageProps {
  variant: Variant;
  children: ReactNode;
  /**
   * Move o foco para a mensagem ao aparecer. Use quando o elemento que tinha o
   * foco some ou fica desabilitado (ex.: formulário trocado pela confirmação).
   */
  focusOnMount?: boolean;
}

export function FormMessage({ variant, children, focusOnMount = false }: FormMessageProps) {
  const ref = useRef<HTMLDivElement>(null);
  const Icon = ICONS[variant];

  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  return (
    <div
      ref={ref}
      tabIndex={focusOnMount ? -1 : undefined}
      className={`form-message form-message--${variant}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon />
      <div className="form-message__body">{children}</div>
    </div>
  );
}
