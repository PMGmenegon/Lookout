import { FormMessage } from '../../components/ui/FormMessage';
import { AuthLayout } from '../auth/components/AuthLayout';

/** /app — reservado para a tela da demo. Por enquanto, só um aviso. */
export function AppPlaceholderPage() {
  return (
    <AuthLayout
      pageTitle="Em construção"
      title="Em construção."
      subtitle="Aqui vai ficar a tela da demonstração do Lookout."
    >
      <FormMessage variant="info">Esta área ainda está sendo construída. Volte em breve.</FormMessage>
    </AuthLayout>
  );
}
