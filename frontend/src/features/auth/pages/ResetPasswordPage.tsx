import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { FormMessage } from '../../../components/ui/FormMessage';
import { PasswordField } from '../../../components/ui/PasswordField';
import { AuthLayout } from '../components/AuthLayout';
import { PasswordStrength } from '../components/PasswordStrength';
import { useAuthService, useAuthSession } from '../services/AuthServiceContext';
import { authErrorMessage } from '../services/messages';
import { useAuthForm } from '../useAuthForm';
import { useDesktopAutoFocus } from '../useDesktopAutoFocus';
import { validateNewPassword } from '../validation';

export function ResetPasswordPage() {
  const auth = useAuthService();
  const session = useAuthSession();
  const autoFocus = useDesktopAutoFocus();
  const form = useAuthForm({
    initialValues: { password: '', confirmPassword: '' },
    fieldOrder: ['password', 'confirmPassword'],
    validate: validateNewPassword,
    submit: (v) => auth.updatePassword(v.password),
  });
  const submitting = form.status === 'submitting';

  return (
    <AuthLayout
      pageTitle="Redefinir senha"
      title="Redefina sua senha."
      subtitle="Escolha uma nova senha para sua conta."
      footer={<p><Link to="/recuperar-senha">Solicitar novo link de recuperação</Link></p>}
    >
      {form.status === 'success' ? (
        <>
          <FormMessage variant="success" focusOnMount>Sua senha foi alterada.</FormMessage>
          <Link className="btn btn--primary" to="/app">Acessar a plataforma</Link>
        </>
      ) : session === undefined ? (
        <FormMessage variant="info">Verificando o link de recuperação…</FormMessage>
      ) : !session?.isPasswordRecovery && !submitting ? (
        <FormMessage variant="error">Link de recuperação inválido ou expirado. Solicite um novo link.</FormMessage>
      ) : (
        <form className="auth__form" onSubmit={form.handleSubmit} noValidate aria-busy={submitting || undefined}>
          {form.serverError && (
            <FormMessage variant="error" focusOnMount>{authErrorMessage(form.serverError.code, 'reset')}</FormMessage>
          )}
          <PasswordField
            {...form.field('password')}
            label="Nova senha"
            autoComplete="new-password"
            autoFocus={autoFocus}
            renderAfter={(id) => <PasswordStrength id={id} password={form.values.password} />}
          />
          <PasswordField {...form.field('confirmPassword')} label="Confirmar senha" autoComplete="new-password" />
          <Button type="submit" loading={submitting} loadingText="Salvando…">Salvar nova senha</Button>
        </form>
      )}
    </AuthLayout>
  );
}
