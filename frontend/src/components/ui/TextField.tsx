import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertIcon } from './icons';

export interface TextFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'aria-invalid' | 'aria-describedby'> {
  label: string;
  hint?: string;
  error?: string;
  /** Conteúdo dentro do campo, à direita (ex.: botão mostrar/ocultar). */
  endAdornment?: ReactNode;
  /**
   * Conteúdo logo abaixo do campo (ex.: medidor de força da senha). Recebe o id
   * que deve ser usado no elemento raiz; ele entra no aria-describedby do input.
   */
  renderAfter?: (describedById: string) => ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, endAdornment, renderAfter, className, ...inputProps },
  ref,
) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  const hintId = hint && !error ? `${id}-hint` : undefined;
  const afterId = renderAfter ? `${id}-after` : undefined;
  const describedBy = [errorId, hintId, afterId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={['field', error ? 'field--invalid' : '', className ?? ''].filter(Boolean).join(' ')}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className={['field__control', endAdornment ? 'field__control--adorned' : ''].filter(Boolean).join(' ')}>
        <input
          {...inputProps}
          ref={ref}
          id={id}
          className="field__input"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
        />
        {endAdornment && <div className="field__adornment">{endAdornment}</div>}
      </div>
      {afterId && renderAfter?.(afterId)}
      {hintId && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {errorId && (
        <p id={errorId} className="field__error">
          <AlertIcon />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
});
