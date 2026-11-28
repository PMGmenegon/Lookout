import { setMotionPaused, useMotionPaused } from './authMotion';

type Kind = 'link' | 'similar' | 'ring' | 'alert';

interface TickerEvent {
  time: string;
  kind: Kind;
  text: string;
  from?: string;
  to?: string;
}

// Eventos FICTÍCIOS: ilustram o tipo de sinal que o produto gera.
const EVENTS: TickerEvent[] = [
  { time: '14:02:11', kind: 'link', text: 'novo vínculo detectado', from: '#c9e2f1', to: '#a1b2c3' },
  { time: '14:02:34', kind: 'similar', text: 'roteiro parecido · 0,87', from: '#c4d5e6' },
  { time: '14:03:05', kind: 'ring', text: 'caso agrupado em Quadrilha GD', from: '#7f4e19' },
  { time: '14:03:41', kind: 'alert', text: 'indicador emitido para Fintech B · 4 min' },
  { time: '14:04:12', kind: 'link', text: 'telefone em comum', from: '#e81d3a', to: '#a1b2c3' },
  { time: '14:04:58', kind: 'similar', text: 'mesmo padrão de chave Pix', from: '#5b90ad' },
];

function EventItem({ e }: { e: TickerEvent }) {
  return (
    <li className={`auth-ticker__item auth-ticker__item--${e.kind}`}>
      <span className="auth-ticker__time">{e.time}</span>
      <span className="auth-ticker__dot" />
      {e.text}
      {e.from && <span className="auth-ticker__id">{e.from}</span>}
      {e.to && (
        <>
          →<span className="auth-ticker__id">{e.to}</span>
        </>
      )}
    </li>
  );
}

/**
 * Faixa fina no rodapé com eventos fictícios rolando devagar. A lista é
 * decorativa (aria-hidden). O botão fica fora dela e pausa TODAS as animações
 * de fundo (faixa e rede): é o único item focável da decoração (WCAG 2.2.2) e
 * some com prefers-reduced-motion, quando já não há movimento.
 */
export function AuthTicker() {
  const paused = useMotionPaused();

  return (
    <div className={`auth-ticker${paused ? ' auth-ticker--paused' : ''}`}>
      <span className="auth-ticker__label" aria-hidden="true">
        Eventos · simulação
      </span>
      <div className="auth-ticker__viewport" aria-hidden="true">
        {/* Lista duplicada: o loop de translateX(-50%) fica contínuo. */}
        <ul className="auth-ticker__track">
          {EVENTS.map((e) => (
            <EventItem key={e.time} e={e} />
          ))}
          {EVENTS.map((e) => (
            <EventItem key={`${e.time}-dup`} e={e} />
          ))}
        </ul>
      </div>
      <button type="button" className="auth-ticker__toggle" onClick={() => setMotionPaused(!paused)}>
        <span className="auth-ticker__toggle-icon" aria-hidden="true">
          {paused ? '▶' : '❚❚'}
        </span>
        <span className="auth-ticker__sr">{paused ? 'Retomar animações de fundo' : 'Pausar animações de fundo'}</span>
      </button>
    </div>
  );
}
