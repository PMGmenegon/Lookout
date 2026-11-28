import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { FormMessage } from '../../../components/ui/FormMessage';
import { PasswordField } from '../../../components/ui/PasswordField';
import { TextField } from '../../../components/ui/TextField';
import { AuthLayout } from '../components/AuthLayout';
import { useAuthService } from '../services/AuthServiceContext';
import { authErrorMessage } from '../services/messages';
import { useAuthForm } from '../useAuthForm';
import { useDesktopAutoFocus } from '../useDesktopAutoFocus';
import { validateLogin } from '../validation';

export function LoginPage() {
  const auth = useAuthService();
  const autoFocus = useDesktopAutoFocus();
  const form = useAuthForm({
    initialValues: { email: '', password: '' },
    fieldOrder: ['email', 'password'],
    validate: validateLogin,
    submit: (v) => auth.signIn({ email: v.email.trim(), password: v.password }),
    clearOnError: ['password'],
  });
  const submitting = form.status === 'submitting';

  return (
    <AuthLayout
      pageTitle="Entrar"
      title="Bem-vindo de volta."
      subtitle="Acesse seu ambiente de inteligência antifraude."
      footer={
        <p>
          Ainda não tem acesso? <Link to="/cadastro">Criar conta</Link>
        </p>
      }
    >
      {form.status === 'success' ? (
        // Ainda não existe área logada; quando existir, redirecionar aqui com navigate(..., { replace: true }).
        <FormMessage variant="success" focusOnMount>
          Acesso autorizado.
        </FormMessage>
      ) : (
      <form className="auth__form" onSubmit={form.handleSubmit} noValidate aria-busy={submitting || undefined}>
        {form.serverError && <FormMessage variant="error">{authErrorMessage(form.serverError.code, 'signIn')}</FormMessage>}

        <TextField
          {...form.field('email')}
          label="E-mail"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          spellCheck={false}
          placeholder="nome@empresa.com"
          autoFocus={autoFocus}
        />
        <PasswordField
          {...form.field('password')}
          label="Senha"
          autoComplete="current-password"
        />
        <div className="auth__row-end">
          <Link to="/recuperar-senha">Esqueci minha senha</Link>
        </div>

        <Button type="submit" loading={submitting} loadingText="Entrando…">
          Entrar na plataforma
        </Button>
      </form>
      )}
    </AuthLayout>
  );
}
