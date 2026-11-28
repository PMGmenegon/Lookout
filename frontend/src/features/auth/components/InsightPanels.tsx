type Tone = 'teal' | 'cyan' | 'mint';

interface Insight {
  tone: Tone;
  overline: string;
  value: string;
  caption: string;
  /** 0–1: barra de progresso opcional (ex.: similaridade). */
  progress?: number;
}

// Exemplos FICTÍCIOS de como o produto apresenta sinais. Não são dados reais.
const INSIGHTS: Insight[] = [
  {
    tone: 'teal',
    overline: 'Vínculo detectado',
    value: 'Caso #a1b2c3 ↔ #7f4e19',
    caption: 'Ligados pelo mesmo telefone',
  },
  {
    tone: 'cyan',
    overline: 'Similaridade de roteiro',
    value: '0,87',
    caption: 'Roteiro parecido com o caso #c4d5e6',
    progress: 0.87,
  },
  {
    tone: 'mint',
    overline: 'Recorrência',
    value: '3 casos · 2 instituições',
    caption: 'Mesmo padrão nos últimos 30 dias',
  },
];

/** Mini-painéis decorativos ao lado do cartão (só desktop). Todos aria-hidden. */
export function InsightPanels() {
  return (
    <div className="insights" aria-hidden="true">
      <p className="insights__label">Exemplos ilustrativos · dados fictícios</p>
      {INSIGHTS.map((i) => (
        <div key={i.overline} className={`insight insight--${i.tone}`}>
          <p className="insight__overline">{i.overline}</p>
          <p className="insight__value">{i.value}</p>
          <p className="insight__caption">{i.caption}</p>
          {i.progress !== undefined && (
            <div className="insight__bar">
              <span style={{ width: `${Math.round(i.progress * 100)}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
