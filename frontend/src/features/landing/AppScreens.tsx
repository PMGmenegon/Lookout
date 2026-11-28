/**
 * Maquetes das quatro telas da aplicação, usadas na seção #aplicacao.
 * Todo o conteúdo é fictício (dados da demo). Cada maquete é exposta como uma
 * única imagem (role="img" + aria-label); por isso não há headings, links nem
 * controles reais dentro delas.
 */

export type NetworkStatus = "crescendo" | "ativa" | "em-contencao" | "contida";

export const STATUS_LABEL: Record<NetworkStatus, string> = {
  crescendo: "crescendo",
  ativa: "ativa",
  "em-contencao": "em contenção",
  contida: "contida",
};

export function StatusChip({
  status,
  current = true,
}: {
  status: NetworkStatus;
  current?: boolean;
}) {
  return (
    <span
      className="status-chip"
      data-status={status}
      data-current={current ? "true" : undefined}
    >
      <i aria-hidden="true" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function DemoSeal({ children = "Dados fictícios da demo" }: { children?: React.ReactNode }) {
  return <span className="demo-seal">{children}</span>;
}

type Field = {
  label: string;
  value: string;
  score: string;
  mono?: boolean;
  check?: boolean;
};

const FICHA_MARIA: Field[] = [
  { label: "Telefone", value: "+55 83 99812-0050", score: "0,96", mono: true },
  { label: "Canal", value: "Ligação", score: "0,98" },
  { label: "Golpe", value: "Falsa central", score: "0,94" },
  { label: "Chave Pix", value: "seguro@exemplo.com", score: "0,97", mono: true },
  { label: "Valor", value: "R$ 3.500,00", score: "0,99" },
  { label: "Horário", value: "Hoje, 9h40", score: "0,81", check: true },
  { label: "Roteiro", value: "Falso atendente pede Pix para “conta segura”", score: "0,94" },
];

const RELATOS = [
  { canal: "Chat · 09:41", nome: "Maria S.", texto: "“me ligaram de um 83 9981… disseram que eram do banco…”", novo: true },
  { canal: "E-mail · 09:12", nome: "João P.", texto: "“recebi mensagem de entrega e paguei uma taxa…”" },
  { canal: "Agência · 08:55", nome: "Lúcia R.", texto: "“um rapaz se passou pelo meu neto no WhatsApp…”" },
];

export function InboxMock() {
  return (
    <div
      className="step-visual screen-mock"
      role="img"
      aria-label="Maquete da caixa de entrada: três relatos recebidos por chat, e-mail e agência, e a ficha do relato de Maria S. com a confiança de cada campo"
    >
      <span className="overline">RELATOS RECEBIDOS · 3</span>
      <div className="inbox-list">
        {RELATOS.map((r) => (
          <div className="inbox-item" data-active={r.novo ? "true" : undefined} key={r.nome}>
            <span className="mono inbox-meta">{r.canal}</span>
            <strong>{r.nome}</strong>
            <span className="inbox-text">{r.texto}</span>
            {r.novo ? <span className="inbox-new">novo</span> : null}
          </div>
        ))}
      </div>
      <div className="extraction mock-divider">
        <span className="overline ficha-head">
          <span>FICHA · MARIA S.</span>
          <span className="ficha-score-label">confiança da extração</span>
        </span>
        {FICHA_MARIA.map((f) => (
          <div key={f.label}>
            <span>{f.label}</span>
            <strong className={f.mono ? "mono" : undefined}>{f.value}</strong>
            {f.check ? (
              <span className="uncertain">Conferir · {f.score}</span>
            ) : (
              <span className="certainty">{f.score}</span>
            )}
          </div>
        ))}
      </div>
      <div className="mock-actions">
        <span className="mock-button">Corrigir</span>
        <span className="mock-button mock-button-primary">Aprovar ficha</span>
      </div>
      <p className="review-note">
        <span>✓</span>Nada é enviado antes da sua aprovação
      </p>
    </div>
  );
}

const NIVEIS = ["Caso de hoje", "Mesmo número ou chave", "Toda a cadeia", "Mesmo roteiro (IA)"];

const LIGACOES = [
  { caso: "Caso #0031", inst: "Outra instituição", ind: "mesmo telefone +55 83 9****-0050", tipo: "ligação exata", nivel: 2 },
  { caso: "Caso #0044", inst: "Sua instituição", ind: "mesma chave seg***@exemplo.com", tipo: "ligação exata", nivel: 2 },
  { caso: "Caso #0058", inst: "Outra instituição", ind: "via Caso #0031: mesma chave aleatória", tipo: "ligado por outro caso", nivel: 3 },
  { caso: "Caso #0062", inst: "Outra instituição", ind: "resumo neutro do roteiro · 0,86", tipo: "similaridade", nivel: 4 },
];

export function CaseMapMock() {
  return (
    <div
      className="step-visual screen-mock"
      role="img"
      aria-label="Maquete do mapa do caso: o caso de Maria S. no centro, ligado a outros casos por telefone e chave Pix, a um caso de nível 3 pela chave de outro caso da rede, e a casos com roteiro parecido, comparados só pelo resumo neutro do golpe"
    >
      <ol className="level-tabs">
        {NIVEIS.map((n, i) => (
          <li key={n}>
            <b className="mono">{i + 1}</b>
            {n}
          </li>
        ))}
      </ol>
      <svg className="network-svg map-svg" viewBox="0 0 320 172">
        <path className="network-line" d="M120 86 80 58M200 86l40-28M70 50 16 62M70 50 34 96M70 50l2 54M70 50l36 38M250 50l50 10M250 50l38 42" />
        <path className="network-dashed" d="M150 106 112 138M170 106l38 32" />
        <circle className="node-core" cx="70" cy="50" r="12" />
        <circle className="node-core" cx="250" cy="50" r="12" />
        <circle className="case-node" cx="16" cy="62" r="7" />
        <circle className="case-node" cx="34" cy="96" r="7" />
        <circle className="case-node" cx="72" cy="104" r="7" />
        <circle className="case-node" cx="106" cy="88" r="7" />
        <circle className="case-node" cx="300" cy="60" r="7" />
        <circle className="case-node" cx="288" cy="92" r="7" />
        <rect className="case-node map-center" x="116" y="74" width="88" height="32" rx="10" />
        <text x="160" y="95">Maria S.</text>
        <rect className="case-node violet-node" x="78" y="138" width="64" height="28" rx="9" />
        <text className="map-score" x="110" y="157">0,86</text>
        <rect className="case-node violet-node" x="178" y="138" width="64" height="28" rx="9" />
        <text className="map-score" x="210" y="157">0,84</text>
        <text className="node-caption" x="70" y="24">TELEFONE</text>
        <text className="node-caption" x="250" y="24">CHAVE</text>
      </svg>
      <p className="mock-note">
        Nível 3: ligado por outro caso da rede. O #0058 entra pela chave que
        divide com o #0031, que usou o mesmo telefone de Maria. Por roteiro, só
        o resumo neutro do golpe é comparado.
      </p>
      <p className="mock-legend">
        <span><i className="legend-line" /> ligação exata</span>
        <span><i className="legend-dashed" /> roteiro parecido (IA)</span>
      </p>
      <div className="mock-rows">
        {LIGACOES.map((l) => (
          <div className="mock-row" key={l.caso}>
            <span className="mono">{l.caso}</span>
            <span>
              {l.inst} · <span className="mono">{l.ind}</span>
            </span>
            <span className={l.tipo === "similaridade" ? "uncertain" : "certainty"}>
              nível {l.nivel}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Casos por dia (19 dias, total 24). `true` = caso da sua instituição. */
const CASOS_POR_DIA: boolean[][] = [
  [false], [false], [true, false], [false], [false], [true], [true, false], [false],
  [true], [false], [false], [false, true, false], [false], [false], [false, false],
  [true, false], [false], [false], [],
];

const NUMEROS = [
  { n: "…0017", de: 1, ate: 3 },
  { n: "…0018", de: 4, ate: 6 },
  { n: "…0019", de: 7, ate: 9 },
  { n: "…0020", de: 10, ate: 12 },
  { n: "…0021", de: 13, ate: 15 },
  { n: "…0050", de: 16, ate: 19 },
];

export function NetworkMock() {
  return (
    <div
      className="step-visual screen-mock"
      role="img"
      aria-label="Maquete da rede LK-07 em 19 dias: 24 casos em 5 instituições, oito números (seis usados em sequência), onze chaves e duas contas na Fintech A"
    >
      <div className="mock-head">
        <span className="overline">REDE LK-07 · FALSA CENTRAL COM “CONTA SEGURA”</span>
        <StatusChip status="crescendo" />
      </div>
      <p className="mock-summary">
        24 casos · 5 instituições · 8 números · 11 chaves · 19 dias
      </p>
      <div className="timeline-lanes">
        <span className="overline lane-label">CASOS</span>
        <div className="lane lane-cases">
          {CASOS_POR_DIA.map((dia, i) => (
            <span className="lane-day" key={i}>
              {dia.map((sua, j) => (
                <i key={j} data-own={sua ? "true" : undefined} />
              ))}
            </span>
          ))}
        </div>
        <span className="overline lane-label">NÚMEROS</span>
        <div className="lane lane-numbers">
          {NUMEROS.map((n) => (
            <span
              className="mono lane-segment"
              key={n.n}
              style={{ gridColumn: `${n.de} / ${n.ate + 1}` }}
            >
              {n.n}
            </span>
          ))}
        </div>
        <div className="lane-ends mono">
          <span>dia 1</span>
          <span>hoje</span>
        </div>
        <p className="lane-key">
          <span><i data-own="true" /> sua instituição</span>
          <span><i /> outras instituições</span>
        </p>
        <div className="lane-facts">
          <span className="overline">TODOS OS NÚMEROS</span>
          <span>8 números · 6 em sequência + 2 de uso único (…0087, …0088)</span>
          <span className="overline">CHAVES</span>
          <span>11 chaves · 3 e-mails @exemplo.com · 1 telefone · 5 aleatórias · 2 contas</span>
        </div>
      </div>
      <div className="mock-divider">
        <span className="overline">CONTAS NA FINTECH A (SUA INSTITUIÇÃO)</span>
        <div className="mock-rows">
          <div className="mock-row">
            <span className="mono">Ag 0001 · ****0074</span>
            <span>recebeu Pix de 4 vítimas</span>
            <span />
          </div>
          <div className="mock-row">
            <span className="mono">Ag 0001 · ****0071</span>
            <span>recebeu Pix de 2 vítimas</span>
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}

type Acao = { titulo: string; prazo: string; feita?: boolean; emBreve?: boolean; aberta?: boolean };

const ACOES: Acao[] = [
  { titulo: "Bloqueio cautelar das 2 contas laranja na Fintech A", prazo: "Hoje", feita: true },
  { titulo: "Abrir MED do caso de hoje (Maria S.) · prazo de 80 dias", prazo: "Hoje", feita: true },
  { titulo: "Marcar as 11 chaves da rede no DICT", prazo: "Hoje", feita: true, aberta: true },
  { titulo: "Compartilhar indícios com 4 instituições (RC6)", prazo: "", feita: true },
  { titulo: "Comunicar as 2 contas ao Coaf", prazo: "Conforme PLD", feita: true },
  { titulo: "Levar a rede à polícia e ao Ministério Público", prazo: "Em breve", emBreve: true },
  { titulo: "Aviso na hora do Pix para chaves da rede", prazo: "Em breve", emBreve: true },
  { titulo: "Aviso preventivo por push ao perfil-alvo", prazo: "Em breve", emBreve: true },
];

const PASSOS_DICT = [
  "Revisar a evidência de cada chave",
  "Gerar o arquivo de marcação no formato do DICT",
  "Enviar pelo canal DICT da sua instituição",
  "Guardar o protocolo de cada marcação",
];

const ESTADOS: NetworkStatus[] = ["crescendo", "ativa", "em-contencao", "contida"];

export function ActionsMock() {
  return (
    <div
      className="step-visual screen-mock"
      role="img"
      aria-label="Maquete das ações da rede LK-07: oito ações sugeridas, cinco executadas, uma delas por Ana Ribeiro com os quatro passos registrados; três ações marcadas como em breve; a rede está em contenção"
    >
      <span className="overline">ESTADO DA REDE</span>
      <div className="status-track">
        {ESTADOS.map((s) => (
          <StatusChip key={s} status={s} current={s === "em-contencao"} />
        ))}
      </div>
      <ul className="action-list">
        {ACOES.map((a) => (
          <li className="action-item" key={a.titulo} data-done={a.feita ? "true" : undefined}>
            <div className="action-line">
              <span className="action-mark">{a.feita ? "✓" : a.aberta ? "▾" : "○"}</span>
              <span className="action-title">{a.titulo}</span>
              {a.prazo ? (
                <span className={a.emBreve ? "action-tag action-soon" : "action-tag"}>{a.prazo}</span>
              ) : null}
            </div>
            {a.aberta ? (
              <>
                <ol className="action-steps">
                  {PASSOS_DICT.map((p) => (
                    <li key={p}>
                      <span className="action-mark">✓</span>
                      {p}
                    </li>
                  ))}
                </ol>
                <p className="exec-log">Executada por Ana Ribeiro · hoje, 10:32 · 4 de 4 passos</p>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
