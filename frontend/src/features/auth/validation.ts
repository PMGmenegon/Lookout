export type FieldErrors<F extends string> = Partial<Record<F, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const MIN_PASSWORD_LENGTH = 8;
/** Nível mínimo de força aceito no cadastro (escala 0–4). */
export const MIN_PASSWORD_SCORE = 2;

export function validateEmail(value: string, emptyMessage = 'Informe seu e-mail.'): string | undefined {
  const v = value.trim();
  if (!v) return emptyMessage;
  if (!EMAIL_RE.test(v)) return 'Digite um e-mail válido, como nome@empresa.com.';
  return undefined;
}

export type StrengthScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordStrength {
  score: StrengthScore;
  label: '' | 'Fraca' | 'Razoável' | 'Boa' | 'Forte';
  /** Critérios ainda não atendidos, em pt-BR. */
  unmet: string[];
}

const STRENGTH_LABELS: Record<StrengthScore, PasswordStrength['label']> = {
  0: '',
  1: 'Fraca',
  2: 'Razoável',
  3: 'Boa',
  4: 'Forte',
};

export function passwordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: '', unmet: [] };

  const criteria: Array<[boolean, string]> = [
    [password.length >= MIN_PASSWORD_LENGTH, `pelo menos ${MIN_PASSWORD_LENGTH} caracteres`],
    [/[a-z]/.test(password) && /[A-Z]/.test(password), 'letras maiúsculas e minúsculas'],
    [/\d/.test(password), 'um número'],
    [/[^A-Za-z0-9]/.test(password), 'um símbolo'],
  ];

  const met = criteria.filter(([ok]) => ok).length;
  // Senha curta nunca passa de "Fraca", mesmo atendendo aos outros critérios.
  const raw = password.length < MIN_PASSWORD_LENGTH ? Math.min(met, 1) : met;
  const score = Math.max(1, raw) as StrengthScore;

  return {
    score,
    label: STRENGTH_LABELS[score],
    unmet: criteria.filter(([ok]) => !ok).map(([, text]) => text),
  };
}

export interface LoginValues {
  email: string;
  password: string;
}

export function validateLogin(values: LoginValues): FieldErrors<keyof LoginValues> {
  const errors: FieldErrors<keyof LoginValues> = {};
  const email = validateEmail(values.email);
  if (email) errors.email = email;
  if (!values.password) errors.password = 'Informe sua senha.';
  return errors;
}

interface NewPasswordValues {
  password: string;
  confirmPassword: string;
}

export interface SignupValues extends NewPasswordValues {
  fullName: string;
  email: string;
  organization: string;
}

export function validateSignup(values: SignupValues): FieldErrors<keyof SignupValues> {
  const errors: FieldErrors<keyof SignupValues> = {};

  const name = values.fullName.trim();
  if (!name) errors.fullName = 'Informe seu nome completo.';
  else if (name.split(/\s+/).length < 2) errors.fullName = 'Digite seu nome completo.';

  const email = validateEmail(values.email, 'Informe seu e-mail corporativo.');
  if (email) errors.email = email;

  if (!values.organization.trim()) errors.organization = 'Informe o nome da organização.';

  return { ...errors, ...validateNewPassword(values) };
}

export function validateNewPassword(values: NewPasswordValues): FieldErrors<keyof NewPasswordValues> {
  const errors: FieldErrors<keyof NewPasswordValues> = {};

  if (!values.password) errors.password = 'Crie uma senha.';
  else if (values.password.length < MIN_PASSWORD_LENGTH)
    errors.password = `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  else if (passwordStrength(values.password).score < MIN_PASSWORD_SCORE)
    errors.password = 'Escolha uma senha mais forte: combine letras, números e símbolos.';

  if (!values.confirmPassword) errors.confirmPassword = 'Confirme sua senha.';
  else if (values.confirmPassword !== values.password)
    errors.confirmPassword = 'As senhas não coincidem.';

  return errors;
}

export interface ResetValues {
  email: string;
}

export function validateReset(values: ResetValues): FieldErrors<keyof ResetValues> {
  const email = validateEmail(values.email);
  return email ? { email } : {};
}
