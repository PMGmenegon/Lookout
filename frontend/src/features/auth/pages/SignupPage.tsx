import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { FormMessage } from '../../../components/ui/FormMessage';
import { PasswordField } from '../../../components/ui/PasswordField';
import { TextField } from '../../../components/ui/TextField';
import { AuthLayout } from '../components/AuthLayout';
import { PasswordStrength } from '../components/PasswordStrength';
import { useAuthService } from '../services/AuthServiceContext';
import { authErrorMessage } from '../services/messages';
import type { SignUpData } from '../services/types';
import { useAuthForm } from '../useAuthForm';
import { useDesktopAutoFocus } from '../useDesktopAutoFocus';
import { validateSignup } from '../validation';

export function SignupPage() {
  const auth = useAuthService();
  const autoFocus = useDesktopAutoFocus();
  const [result, setResult] = useState<{ data: SignUpData; email: string } | null>(null);

  const form = useAuthForm<
    { fullName: string; email: string; organization: string; password: string; confirmPassword: string },
    SignUpData
  >({
    initialValues: { fullName: '', email: '', organization: '', password: '', confirmPassword: '' },
    fieldOrder: ['fullName', 'email', 'organization', 'password', 'confirmPassword'],
    validate: validateSignup,
    submit: (v) =>
      auth.signUp({
        fullName: v.fullName.trim(),
        email: v.email.trim(),
        organization: v.organization.trim(),
        password: v.password,
      }),
    onSuccess: (data, v) => setResult({ data, email: v.email.trim() }),
  });
  const submitting = form.status === 'submitting';
  const backToLogin = (
    <p>
      Já tem uma conta? <Link to="/login">Entrar</Link>
    </p>
  );

  if (result) {
    return (
      <AuthLayout
        pageTitle="Conta criada"
        title="Conta criada."
        subtitle="Seu acesso ao ambiente de inteligência antifraude do Lookout está pronto."
        width="wide"
      >
        <FormMessage variant="success" focusOnMount>
          {result.data.needsEmailConfirmation ? (
            <>
              Enviamos um link de confirmação para <strong>{result.email}</strong>. Confirme o e-mail para
              acessar a plataforma.
            </>
          ) : (
            'Conta criada. Você já pode acessar a plataforma.'
          )}
        </FormMessage>
        <Link className="btn btn--primary" to="/login">
          Ir para o login
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      pageTitle="Criar conta"
      title="Comece a proteger melhor."
      subtitle="Crie seu acesso ao ambiente de inteligência antifraude do Lookout."
      width="wide"
      footer={backToLogin}
    >
      <form className="auth__form" onSubmit={form.handleSubmit} noValidate aria-busy={submitting || undefined}>
        {form.serverError && (
          <FormMessage variant="error" focusOnMount>
            {authErrorMessage(form.serverError.code, 'signUp')}
          </FormMessage>
        )}

        <TextField
          {...form.field('fullName')}
          label="Nome completo"
          autoComplete="name"
          autoFocus={autoFocus}
        />
        <TextField
          {...form.field('email')}
          label="E-mail corporativo"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="nome@empresa.com"
        />
        <TextField
          {...form.field('organization')}
          label="Nome da organização"
          autoComplete="organization"
          hint="Instituição ou empresa em que você atua."
        />
        <PasswordField
          {...form.field('password')}
          label="Senha"
          autoComplete="new-password"
          renderAfter={(id) => <PasswordStrength id={id} password={form.values.password} />}
        />
        <PasswordField {...form.field('confirmPassword')} label="Confirmar senha" autoComplete="new-password" />

        <Button type="submit" loading={submitting} loadingText="Criando conta…">
          Criar minha conta
        </Button>
      </form>
    </AuthLayout>
  );
}
