import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { FormMessage } from '../../../components/ui/FormMessage';
import { TextField } from '../../../components/ui/TextField';
import { AuthLayout } from '../components/AuthLayout';
import { useAuthService } from '../services/AuthServiceContext';
import { authErrorMessage } from '../services/messages';
import { useAuthForm } from '../useAuthForm';
import { useDesktopAutoFocus } from '../useDesktopAutoFocus';
import { validateReset } from '../validation';

export function ForgotPasswordPage() {
  const auth = useAuthService();
  const autoFocus = useDesktopAutoFocus();
  const form = useAuthForm({
    initialValues: { email: '' },
    fieldOrder: ['email'],
    validate: validateReset,
    submit: (v) => auth.requestPasswordReset(v.email.trim()),
  });
  const submitting = form.status === 'submitting';

  return (
    <AuthLayout
      pageTitle="Recuperar senha"
      title="Recupere seu acesso."
      subtitle="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
      footer={
        <p>
          Lembrou a senha? <Link to="/login">Voltar ao login</Link>
        </p>
      }
    >
      {form.status === 'success' ? (
        <FormMessage variant="success" focusOnMount>
          Se houver uma conta com este e-mail, você receberá em instantes um link para redefinir a senha.
        </FormMessage>
      ) : (
        <form className="auth__form" onSubmit={form.handleSubmit} noValidate aria-busy={submitting || undefined}>
          {form.serverError && (
            <FormMessage variant="error" focusOnMount>{authErrorMessage(form.serverError.code, 'reset')}</FormMessage>
          )}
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
          <Button type="submit" loading={submitting} loadingText="Enviando…">
            Enviar link de recuperação
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
