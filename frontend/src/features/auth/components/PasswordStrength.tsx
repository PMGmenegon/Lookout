import { passwordStrength } from '../validation';
import './PasswordStrength.css';

export function PasswordStrength({ id, password }: { id: string; password: string }) {
  const { score, label, unmet } = passwordStrength(password);

  return (
    <div id={id} className={`strength strength--${score}`}>
      <div className="strength__bars" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={n <= score ? 'strength__bar strength__bar--on' : 'strength__bar'} />
        ))}
      </div>
      {/* Sem aria-live: o texto já é lido pelo aria-describedby do campo; anunciar a cada tecla seria ruído. */}
      <p className="strength__text">
        {score === 0 ? (
          'Mínimo de 8 caracteres. Para uma senha forte, combine maiúsculas, minúsculas, números e símbolos.'
        ) : (
          <>
            <span className="strength__label">Força: {label}.</span>
            {unmet.length > 0 && <span> Adicione {joinPt(unmet)}.</span>}
          </>
        )}
      </p>
    </div>
  );
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}
