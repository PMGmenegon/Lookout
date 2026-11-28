import { useEffect, useRef, useState, type ChangeEvent, type FocusEvent, type FormEvent } from 'react';
import type { AuthError, AuthResult } from './services/types';
import type { FieldErrors } from './validation';

export type FormStatus = 'idle' | 'submitting' | 'success' | 'error';

interface Options<V extends Record<string, string>, T> {
  initialValues: V;
  /** Ordem visual dos campos, usada para focar o primeiro inválido. */
  fieldOrder: Array<keyof V & string>;
  validate: (values: V) => FieldErrors<keyof V & string>;
  submit: (values: V) => Promise<AuthResult<T>>;
  onSuccess?: (data: T, values: V) => void;
  /**
   * Campos limpos quando o servidor retorna erro (ex.: senha no login).
   * O primeiro deles recebe o foco depois do erro.
   */
  clearOnError?: Array<keyof V & string>;
}

/**
 * Estado de formulário de autenticação:
 * - erros aparecem depois que o campo é preenchido e perde o foco, ou no envio
 *   (campo obrigatório vazio só acusa no envio, para não "pular" a tela ao sair dele);
 * - no envio inválido, o foco vai para o primeiro campo com erro;
 * - o serviço nunca deixa o formulário travado, mesmo se lançar exceção.
 */
export function useAuthForm<V extends Record<string, string>, T = void>({
  initialValues,
  fieldOrder,
  validate,
  submit,
  onSuccess,
  clearOnError = [],
}: Options<V, T>) {
  type Field = keyof V & string;

  const [values, setValues] = useState<V>(initialValues);
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<FormStatus>('idle');
  const [serverError, setServerError] = useState<AuthError | null>(null);
  const inputs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const inFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Após erro do servidor, devolve o foco a um campo útil (o botão estava
  // desabilitado e o navegador teria jogado o foco para o <body>).
  const errorFocusField = clearOnError[0];
  useEffect(() => {
    if (status === 'error' && errorFocusField) inputs.current[errorFocusField]?.focus();
  }, [status, errorFocusField]);

  const allErrors = validate(values);
  const visibleError = (name: Field): string | undefined =>
    submitted || touched[name] ? allErrors[name] : undefined;

  const field = (name: Field) => ({
    name,
    value: values[name],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setValues((prev) => ({ ...prev, [name]: value }));
    },
    onBlur: (e: FocusEvent<HTMLInputElement>) => {
      if (e.target.value === '') return;
      setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }));
    },
    error: visibleError(name),
    readOnly: status === 'submitting',
    ref: (el: HTMLInputElement | null) => {
      inputs.current[name] = el;
    },
  });

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlight.current) return;

    setSubmitted(true);
    setServerError(null);
    const errors = validate(values);
    const firstInvalid = fieldOrder.find((f) => errors[f]);
    if (firstInvalid) {
      setStatus('idle');
      inputs.current[firstInvalid]?.focus();
      return;
    }

    inFlight.current = true;
    setStatus('submitting');

    let result: AuthResult<T>;
    try {
      result = await submit(values);
    } catch (err) {
      result = { ok: false, error: { code: 'unknown', detail: String(err) } };
    } finally {
      inFlight.current = false;
    }

    if (!mounted.current) return;

    if (result.ok) {
      setStatus('success');
      onSuccess?.(result.data, values);
      return;
    }

    setServerError(result.error);
    setStatus('error');
    if (clearOnError.length) {
      setValues((prev) => {
        const next = { ...prev };
        for (const f of clearOnError) (next as Record<string, string>)[f] = '';
        return next;
      });
      setTouched((prev) => {
        const next = { ...prev };
        for (const f of clearOnError) delete next[f];
        return next;
      });
      setSubmitted(false);
    }
  };

  return { values, status, serverError, field, handleSubmit };
}
