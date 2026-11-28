import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { BrandLogo } from '../../components/BrandLogo';
import "./landing.css";
import { ThemeToggle } from '../../theme/ThemeToggle';
import { useVisualEffects } from "./useVisualEffects";
import {
  ActionsMock,
  CaseMapMock,
  DemoSeal,
  InboxMock,
  NetworkMock,
  StatusChip,
} from "./AppScreens";

const PILOT_URL =
  "https://github.com/PMGmenegon/Lookout/issues/new?title=Interesse%20em%20piloto%20Lookout&amp;body=Ol%C3%A1!%20Tenho%20interesse%20em%20conversar%20sobre%20um%20piloto%20do%20Lookout.%0A%0AInstitui%C3%A7%C3%A3o%3A%20%0AContato%20profissional%3A%20";

/** Link de nota para a lista de fontes (#fonte-N). */
function SourceRef({ n, label }: { n: number; label?: string }) {
  return (
    <a className="source-ref" href={`#fonte-${n}`} aria-label={label ?? `Fonte ${n}`}>
      [{n}]
    </a>
  );
}

/**
 * As fontes ficam recolhidas num <details>. Como :target não abre <details>,
 * qualquer link #fonte-N (clique, hashchange ou carregamento) abre o painel.
 */
function useSourcesDetails() {
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const open = (hash: string, scroll: boolean) => {
      if (!/^#fonte-\d+$/.test(hash) || !details.current) return;
      details.current.open = true;
      if (!scroll) return;
      document
        .getElementById(hash.slice(1))
        ?.scrollIntoView?.({ block: "start", behavior: reduce.matches ? "auto" : "smooth" });
    };
    const onHash = () => open(window.location.hash, true);
    const onClick = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href^="#fonte-"]')
          : null;
      // Abre antes da navegação padrão, para o navegador rolar até o item visível.
      if (link) open(link.hash, false);
    };
    open(window.location.hash, true);
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return details;
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sources = useSourcesDetails();
  useVisualEffects();

  useEffect(() => {
    document.title = "Lookout — Do relato à quadrilha, numa tela só.";
  }, []);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menuOpen) {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Element && !event.target.closest(".nav"))
        setMenuOpen(false);
    };
    const desktop = window.matchMedia("(min-width: 761px)");
    const resize = () => setMenuOpen(false);
    document.addEventListener("keydown", close);
    document.addEventListener("click", outside);
    desktop.addEventListener("change", resize);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("click", outside);
      desktop.removeEventListener("change", resize);
    };
  }, [menuOpen]);
  return (
    <div className="landing-page">
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="ambient" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <header className="site-header">
        <nav className="nav glass" aria-label="Navegação principal">
          <a className="brand" href="#inicio" aria-label="Lookout — início">
            <BrandLogo />
          </a>
          <button
            className="menu-toggle"
            type="button"
            aria-expanded={menuOpen}
            aria-controls="nav-links"
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            onClick={() => setMenuOpen(!menuOpen)}
            ref={menuButton}
          >
            <span />
            <span />
          </button>
          <div
            className={`nav-links${menuOpen ? " is-open" : ""}`}
            id="nav-links"
            onClick={() => setMenuOpen(false)}
          >
            <a href="#aplicacao">Aplicação</a>
            <a href="#dados">Dados</a>
            <a href="#beneficios">Benefícios</a>
            <a href="#caso">Um caso do início ao fim</a>
            <a href="#seguranca">Segurança</a>
            <Link to="/login">Entrar</Link>
            <Link className="nav-signup-mobile" to="/cadastro">
              Cadastrar
            </Link>
          </div>
          <ThemeToggle />
          <Link className="button button-small nav-cta" to="/cadastro">
            Cadastrar <span aria-hidden="true">→</span>
          </Link>
        </nav>
      </header>
      <main id="conteudo">
        <section
          className="hero container"
          id="inicio"
          aria-labelledby="hero-title"
        >
          <div className="hero-copy">
            <span className="eyebrow pill">
              <i aria-hidden="true" /> Para quem cuida de fraude e pós-golpe Pix
            </span>
            <h1 id="hero-title">
              Do relato à quadrilha,{" "}
              <br />
              <span className="gradient-text">numa tela só.</span>
            </h1>
            <p className="hero-description">
              O relato da vítima vira uma ficha automaticamente. A ficha se liga
              a casos de várias instituições. Você vê a rede inteira e decide o
              que fazer.
            </p>
            <div className="hero-buttons">
              <Link
                className="button"
                to="/login"
                aria-label="Entrar na plataforma"
              >
                Entrar <span aria-hidden="true">→</span>
              </Link>
              <a className="text-link" href="#aplicacao">
                Ver a aplicação <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="hero-note">
              <span className="small-check" aria-hidden="true">
                ✓
              </span>{" "}
              A IA organiza. Você decide.
            </p>
          </div>
          <figure className="product-figure">
            <div
              className="product-window glass spotlight"
              role="img"
              aria-label="Exemplo de ficha estruturada do caso de Maria S., com a confiança da extração em cada campo e um mini grafo de casos ligados pelo mesmo telefone e por roteiro parecido. Dados fictícios da demo."
            >
              <div className="window-toolbar" aria-hidden="true">
                <span className="window-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>LOOKOUT / CAIXA DE ENTRADA</span>
                <span className="live-label">
                  <i /> Ficha estruturada
                </span>
                <span className="demo-seal">Dados fictícios da demo</span>
              </div>
              <div className="case-content" aria-hidden="true">
                <div className="case-heading">
                  <div>
                    <span className="overline">
                      CASO DE HOJE · MARIA S., 58
                    </span>
                    <p className="case-title">Falsa central com “conta segura”</p>
                  </div>
                  <span className="case-id">Caso #0050</span>
                </div>
                <div className="connection-alert">
                  <span className="connection-icon" aria-hidden="true">
                    ⌁
                  </span>
                  <p>
                    Ligado a <strong>4 casos</strong>
                    <br />
                    pelo telefone{" "}
                    <span className="mono">+55 83 9****-0050</span>
                  </p>
                  <span aria-hidden="true">↗</span>
                </div>
                <div className="case-fields">
                  <div className="field-panel">
                    <p className="field-title">
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M5 2H2c0 9 7 16 16 16v-3l-4-2-2 2-7-7 2-2z" />
                      </svg>
                      Contato
                    </p>
                    <dl>
                      <div>
                        <dt>
                          Telefone <span>0,96</span>
                        </dt>
                        <dd className="mono">+55 83 99812-0050</dd>
                      </div>
                      <div>
                        <dt>
                          Canal <span>0,98</span>
                        </dt>
                        <dd>Ligação</dd>
                      </div>
                      <div>
                        <dt>
                          Golpe <span>0,94</span>
                        </dt>
                        <dd>Falsa central</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="field-panel">
                    <p className="field-title">
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <rect x="2" y="4" width="16" height="12" rx="3" />
                        <path d="M2 8h16M5 12h3" />
                      </svg>
                      Dinheiro
                    </p>
                    <dl>
                      <div>
                        <dt>
                          Chave <span>0,97</span>
                        </dt>
                        <dd className="mono">seguro@exemplo.com</dd>
                      </div>
                      <div>
                        <dt>
                          Valor <span>0,99</span>
                        </dt>
                        <dd>R$ 3.500,00</dd>
                      </div>
                      <div>
                        <dt>
                          Horário <span>0,81</span>
                        </dt>
                        <dd>Hoje, 9h40</dd>
                      </div>
                    </dl>
                  </div>
                </div>
                <div className="script-excerpt">
                  <span className="overline">
                    ROTEIRO IDENTIFICADO{" "}
                    <span className="confidence">0,94</span>
                  </span>
                  <p>
                    “Falso atendente pede transferência para uma ‘conta segura’
                    para cancelar uma compra.”
                  </p>
                </div>
                <div className="mini-network">
                  <div className="network-label">
                    <span className="overline">ALÉM DO CASO ISOLADO</span>
                    <span className="network-key">
                      <i /> Mesmo telefone <i /> Roteiro parecido
                    </span>
                  </div>
                  <svg
                    className="network-svg"
                    viewBox="0 0 460 132"
                    role="img"
                    aria-labelledby="network-title network-desc"
                  >
                    <title id="network-title">
                      Conexões entre casos fictícios
                    </title>
                    <desc id="network-desc">
                      O caso A está ligado ao caso B pelo mesmo telefone. O caso
                      C está ligado pelo roteiro parecido, mesmo com outro
                      número.
                    </desc>
                    <path className="network-line" d="M77 53h130M233 53h135" />
                    <path className="network-dashed" d="M220 66v37h103" />
                    <circle className="node-halo" cx="220" cy="53" r="27" />
                    <circle className="node-core" cx="220" cy="53" r="16" />
                    <path
                      className="phone-mark"
                      d="M215 47c0 8 3 11 11 11l1-4-4-1-1 2-4-4 2-1-1-4z"
                    />
                    <rect
                      className="case-node"
                      x="25"
                      y="33"
                      width="81"
                      height="40"
                      rx="12"
                    />
                    <text x="65" y="58">
                      Caso A
                    </text>
                    <rect
                      className="case-node"
                      x="339"
                      y="33"
                      width="91"
                      height="40"
                      rx="12"
                    />
                    <text x="384" y="58">
                      Caso B
                    </text>
                    <rect
                      className="case-node violet-node"
                      x="324"
                      y="88"
                      width="106"
                      height="31"
                      rx="10"
                    />
                    <text x="377" y="109">
                      Caso C
                    </text>
                    <text className="node-caption" x="220" y="20">
                      TELEFONE
                    </text>
                    <text
                      className="node-caption violet-caption"
                      x="210"
                      y="108"
                    >
                      ROTEIRO PARECIDO
                    </text>
                  </svg>
                </div>
                <div className="case-footer">
                  <span>
                    <i aria-hidden="true" /> Pronto para revisão
                  </span>
                  <span>
                    Você tem a última palavra{" "}
                    <span aria-hidden="true">↗</span>
                  </span>
                </div>
              </div>
            </div>
            <div
              className="network-summary glass"
              role="group"
              aria-label="Resumo da rede LK-07, dados fictícios da demo"
            >
              <div className="network-summary-head">
                <span className="overline">REDE LK-07 · FALSA CENTRAL</span>
                <StatusChip status="crescendo" />
              </div>
              <dl>
                <div>
                  <dt>casos</dt>
                  <dd>24</dd>
                </div>
                <div>
                  <dt>instituições</dt>
                  <dd>5</dd>
                </div>
                <div>
                  <dt>números</dt>
                  <dd>8</dd>
                </div>
                <div>
                  <dt>chaves</dt>
                  <dd>11</dd>
                </div>
                <div>
                  <dt>dias</dt>
                  <dd>19</dd>
                </div>
              </dl>
              <DemoSeal />
            </div>
            <figcaption>
              Dados fictícios da demo. Nomes, telefones e chaves são inventados.
            </figcaption>
          </figure>
          <a className="scroll-cue" href="#aplicacao">
            <span aria-hidden="true">↓</span> Veja as quatro telas
          </a>
        </section>

        <section
          className="section container"
          id="aplicacao"
          aria-labelledby="app-title"
        >
          <div className="section-heading split-heading reveal">
            <div>
              <p className="eyebrow">01 / A APLICAÇÃO</p>
              <h2 id="app-title">
                Quatro telas.
                <br />
                <span className="muted">Do primeiro relato à ação registrada.</span>
              </h2>
            </div>
            <p>
              É o que você usa no dia a dia. Os exemplos abaixo usam dados
              fictícios da demo.
            </p>
          </div>
          <div className="steps">
            <article className="step app-screen glass reveal" id="tela-caixa">
              <div className="step-copy">
                <span className="step-number">01</span>
                <h3>Caixa de entrada</h3>
                <p>
                  O relato chega por chat, e-mail ou agência, do jeito que a
                  vítima contou. O Lookout transforma o texto em ficha
                  automaticamente: telefone, canal, golpe, chave Pix, valor,
                  horário e roteiro, cada campo com a confiança da extração. Você
                  confere, corrige o que precisar e aprova.
                </p>
                <DemoSeal />
              </div>
              <InboxMock />
            </article>
            <article className="step app-screen glass reveal" id="tela-mapa">
              <div className="step-copy">
                <span className="step-number">02</span>
                <h3>Mapa do caso</h3>
                <p>
                  A ficha aprovada procura outros casos. Mesmo telefone e mesma
                  chave Pix são ligações exatas; roteiro parecido é encontrado
                  por IA e mostra a pontuação. Na comparação por roteiro entra
                  só o resumo neutro do roteiro do golpe (sem relato, nome, valor
                  ou telefone). Os níveis de 1 a 4 dizem quão perto cada caso
                  está do seu.
                </p>
                <DemoSeal />
              </div>
              <CaseMapMock />
            </article>
            <article className="step app-screen glass reveal" id="tela-rede">
              <div className="step-copy">
                <span className="step-number">03</span>
                <h3>Rede</h3>
                <p>
                  Os casos ligados formam uma rede, mostrada na linha do tempo.
                  Você vê a quadrilha trocar de número a cada poucos dias, trocar
                  de chave e usar contas abertas na sua própria instituição.
                </p>
                <DemoSeal />
              </div>
              <NetworkMock />
            </article>
            <article className="step app-screen glass reveal" id="tela-acoes">
              <div className="step-copy">
                <span className="step-number">04</span>
                <h3>Ações</h3>
                <p>
                  Para cada rede, o Lookout sugere ações com os passos de cada
                  uma. Você escolhe o que executar, e fica registrado quem fez,
                  quando e quais passos. O estado da rede acompanha: crescendo,
                  ativa, em contenção, contida.
                </p>
                <p className="seal-line">
                  <DemoSeal />
                  <span className="source-note">
                    Prazo do MED: 80 dias{" "}
                    <SourceRef n={4} label="Fonte 4: prazo do MED" />
                  </span>
                </p>
              </div>
              <ActionsMock />
            </article>
          </div>
        </section>

        <section
          className="section container"
          id="dados"
          aria-labelledby="data-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">02 / OS DADOS</p>
            <h2 id="data-title">
              O que tem em cada ficha.
              <br />
              <span className="muted">E o que nunca sai da sua instituição.</span>
            </h2>
            <p>
              O Lookout liga casos entre instituições sem levar o relato de uma
              para a outra.
            </p>
          </div>
          <div className="business-model data-columns glass reveal">
            <div>
              <h3>Numa ficha</h3>
              <ul className="data-list">
                <li>Contato: telefone e canal (ligação, mensagem, rede social).</li>
                <li>Golpe: tipo e roteiro, em uma frase.</li>
                <li>Dinheiro: chave Pix, valor e horário.</li>
                <li>Confiança de 0 a 1 em cada campo extraído.</li>
                <li>Vítima: nome e idade, visíveis só na instituição dela.</li>
              </ul>
            </div>
            <div>
              <h3>Numa rede</h3>
              <ul className="data-list">
                <li>Código e nome, como LK-07 · Falsa central.</li>
                <li>Estado: crescendo, ativa, em contenção ou contida.</li>
                <li>Casos, instituições e período.</li>
                <li>Indicadores: números, chaves e contas usadas.</li>
              </ul>
            </div>
          </div>
          <div className="data-table-wrap glass reveal">
            <h3>O que você vê e o que fica protegido</h3>
            <table className="data-table">
              <caption className="sr-only">
                Visibilidade dos dados por origem do caso
              </caption>
              <thead>
                <tr>
                  <th scope="col">Origem do caso</th>
                  <th scope="col">Você vê</th>
                  <th scope="col">Fica protegido</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Sua instituição</th>
                  <td data-label="Você vê">
                    Relato completo, ficha, nome e idade da vítima, valor, contas
                    e chaves.
                  </td>
                  <td data-label="Fica protegido">Nada a mais: o dado é seu.</td>
                </tr>
                <tr>
                  <th scope="row">Outras instituições</th>
                  <td data-label="Você vê">
                    Só o indicador mascarado (ex.:{" "}
                    <span className="mono">+55 84 9****-0020</span> ou{" "}
                    <span className="mono">seg***@exemplo.com</span>), o tipo de
                    golpe e a data.
                  </td>
                  <td data-label="Fica protegido">
                    Relato, valor do caso, idade e nome da vítima. Nunca saem da
                    instituição de origem.
                  </td>
                </tr>
                <tr>
                  <th scope="row">Comparação por roteiro (IA)</th>
                  <td data-label="Você vê">
                    Que existe um caso com roteiro parecido e a pontuação (ex.:
                    0,86). Na comparação entra só o resumo neutro do roteiro do
                    golpe.
                  </td>
                  <td data-label="Fica protegido">
                    Relato, nome, valor e telefone: não entram na comparação.
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="source-note">
              Valores de casos de outras instituições não aparecem para você.
            </p>
          </div>
          <div className="step-visual connections link-signals reveal">
            <h3>O que liga um caso a outro</h3>
            <div>
              <span className="signal-icon" aria-hidden="true">
                ⌁
              </span>
              <p>
                <strong>Mesmo telefone</strong>
                <br />
                Ligação exata.
              </p>
            </div>
            <div>
              <span className="signal-icon" aria-hidden="true">
                ⌁
              </span>
              <p>
                <strong>Mesma chave Pix</strong>
                <br />
                Ligação exata.
              </p>
            </div>
            <div>
              <span className="signal-icon violet" aria-hidden="true">
                ✧
              </span>
              <p>
                <strong>Roteiro parecido</strong>
                <br />
                Similaridade por IA sobre o resumo neutro do roteiro do golpe
                (sem relato, nome, valor ou telefone). A pontuação aparece ao
                lado, de 0 a 1 (ex.: 0,86).
              </p>
            </div>
            <p className="source-note">
              São indícios para investigação, não prova de autoria.
            </p>
          </div>
          <aside className="ai-note glass reveal">
            <span className="ai-symbol" aria-hidden="true">
              ✧
            </span>
            <div>
              <h3>Por que o telefone e o roteiro</h3>
              <p>
                Nas fontes públicas que consultamos, nem o DICT nem a RC6 têm o
                telefone do golpista como campo{" "}
                <SourceRef n={12} label="Fonte 12: DICT e RC6" />. E o mesmo
                golpe é contado de jeitos diferentes por cada vítima: sem IA, só
                se ligariam casos com o número idêntico.
              </p>
            </div>
          </aside>
        </section>

        <section
          className="section container"
          id="beneficios"
          aria-labelledby="benefits-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">03 / O QUE VOCÊ GANHA</p>
            <h2 id="benefits-title">
              O que muda no seu dia.
            </h2>
          </div>
          <div className="three-grid">
            {[
              ["≡", "Menos leitura manual", "O relato chega como ficha. Você revisa campos com confiança marcada em vez de ler texto solto e copiar dados."],
              ["⌁", "Contexto que você não tinha", "Você descobre que o seu caso se repete em outras instituições, sem ver o relato de ninguém."],
              ["◷", "Prioridade clara", "O estado de cada rede mostra onde agir primeiro: crescendo pede ação hoje; contida pode esperar."],
              ["◎", "A conta laranja da casa", "Quando a rede usa contas abertas na sua instituição, elas aparecem marcadas como “Conta na Fintech A”."],
              ["▤", "Evidência pronta", "MED, marcação no DICT, compartilhamento pela RC6 e comunicação ao Coaf saem do mesmo lugar, com os mesmos indícios."],
              ["✓", "Trilha de auditoria", "Cada ação registra quem executou, quando e quais passos. O gestor acompanha pelo registro das ações."],
            ].map(([icon, title, text]) => (
              <article className="feature-card glass spotlight reveal" key={title}>
                <span className="feature-icon" aria-hidden="true">
                  {icon}
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>

        <section
          className="section container"
          id="caso"
          aria-labelledby="case-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">04 / DE PONTA A PONTA</p>
            <h2 id="case-title">
              Um caso do início ao fim.
              <br />
              <span className="muted">Maria S., 58 anos: um relato, uma rede, cinco passos.</span>
            </h2>
            <p>
              <DemoSeal>Dados fictícios da demo · Maria S. é uma personagem inventada</DemoSeal>
            </p>
          </div>
          <ol className="case-timeline">
            <li className="glass reveal">
              <span className="step-number">01</span>
              <span className="overline">RELATO</span>
              <h3>O relato chega</h3>
              <p>
                Maria conta pelo chat que recebeu uma ligação do “banco” e
                transferiu R$ 3.500,00 para uma “conta segura”.
              </p>
            </li>
            <li className="glass reveal">
              <span className="step-number">02</span>
              <span className="overline">FICHA</span>
              <h3>A ficha sai automaticamente do relato</h3>
              <p>
                Telefone, canal, golpe, chave, valor, horário e roteiro, cada um
                com a confiança da extração. O horário vem com 0,81 e você
                confere antes de aprovar.{" "}
                <a className="inline-link" href="#tela-caixa">
                  Ver a caixa de entrada
                </a>
              </p>
            </li>
            <li className="glass reveal">
              <span className="step-number">03</span>
              <span className="overline">LIGAÇÃO</span>
              <h3>Um telefone, quatro casos</h3>
              <p>
                O número <span className="mono">(83) 99812-0050</span> aparece
                em 4 casos da rede, inclusive em outras instituições.{" "}
                <a className="inline-link" href="#tela-mapa">
                  Ver o mapa do caso
                </a>
              </p>
            </li>
            <li className="glass reveal">
              <span className="step-number">04</span>
              <span className="overline">REDE</span>
              <h3>Aparece a LK-07</h3>
              <p>
                Os casos formam a rede LK-07: 24 casos, 5 instituições, 19 dias.
                Duas das contas usadas são da Fintech A.{" "}
                <a className="inline-link" href="#tela-rede">
                  Ver a rede
                </a>
              </p>
            </li>
            <li className="glass reveal">
              <span className="step-number">05</span>
              <span className="overline">AÇÃO</span>
              <h3>Você escolhe e fica registrado</h3>
              <p>
                Você abre o MED da Maria, pede o bloqueio cautelar das contas e
                marca as chaves no DICT. Cada ação guarda quem fez, quando e
                quais passos.
              </p>
            </li>
          </ol>
          <a className="text-link case-more reveal" href="#tela-acoes">
            Ver a tela de ações <span aria-hidden="true">↑</span>
          </a>
        </section>

        <section
          className="section principles-section container"
          id="seguranca"
          aria-labelledby="principles-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">05 / SEGURANÇA E CONTROLE</p>
            <h2 id="principles-title">
              Você decide.
              <br />
              <span className="muted">O Lookout prepara.</span>
            </h2>
          </div>
          <div className="principles-grid">
            <article className="principle reveal">
              <span aria-hidden="true">01 /</span>
              <h3>O analista decide</h3>
              <p>
                A IA prepara a ficha, as ligações e as ações. Nada é executado
                sozinho: nenhuma conta é bloqueada e nenhuma chave é marcada sem
                a sua aprovação.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">02 /</span>
              <h3>Nenhuma chamada ao Banco Central</h3>
              <p>
                O Lookout não se conecta ao DICT, ao MED nem a outro sistema do
                Banco Central, e não é participante do Pix. Ele prepara o arquivo
                ou o rascunho; quem envia é a sua instituição, pelos canais que
                já usa.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">03 /</span>
              <h3>Privacidade entre instituições</h3>
              <p>
                Outras instituições veem só indicadores mascarados, tipo de golpe
                e data. Relato, valor de cada caso, nome e idade da vítima ficam
                na origem.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">04 /</span>
              <h3>O dado é do cliente</h3>
              <p>
                A instituição é dona do dado bruto. Ligar indicadores não
                significa compartilhar relatos.
              </p>
            </article>
          </div>
          <div className="comparison glass reveal">
            <div>
              <span className="overline">INFRAESTRUTURA DO BANCO CENTRAL</span>
              <h3>Segue a conta.</h3>
              <p>Transação → conta → caminho do dinheiro</p>
            </div>
            <span className="comparison-plus">
              <span aria-hidden="true">+</span>
              <span className="sr-only">complementa</span>
            </span>
            <div className="comparison-lookout">
              <span className="overline">LOOKOUT</span>
              <h3>Segue o golpista.</h3>
              <p>Relato → contato + roteiro → casos conectados</p>
            </div>
          </div>
          <p className="comparison-note reveal">
            Não substituímos o MED nem o DICT. O MED 2.0 entrou em produção em
            11/05/2026 <SourceRef n={8} label="Fonte 8: Fórum Pix, BCB" /> e
            rastreia o dinheiro; o Lookout cuida do contato e do roteiro. O
            atendimento e a contestação continuam com a instituição da vítima.
          </p>
        </section>

        <section
          className="section container proof-section"
          id="problema"
          aria-labelledby="problem-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">POR QUE AGIR CEDO IMPORTA</p>
            <h2 id="problem-title">
              O dinheiro sai.{" "}
              <span className="muted">Quase nada volta.</span>
            </h2>
          </div>
          <div className="proof-strip">
            <article className="stat-card glass reveal">
              <div className="card-top">
                <span>RECUPERAÇÃO</span>
                <a href="#fonte-1" aria-label="Fonte 1: dados abertos do BCB">
                  [1] ↗
                </a>
              </div>
              <p
                className="stat-number risk"
                data-count="9"
                data-prefix="~"
                data-suffix="%"
              >
                ~9%
              </p>
              <h3>
                Em 2025, só cerca de 9% do valor de fraude reconhecido voltou às
                vítimas pelo MED.
              </h3>
              <p className="source-note">
                Dados abertos do BCB · R$ 696 mi de R$ 7,77 bi (8,96%).
              </p>
            </article>
            <article className="stat-card glass reveal">
              <div className="card-top">
                <span>SEM SALDO</span>
                <a href="#fonte-1" aria-label="Fonte 1: dados abertos do BCB">
                  [1] ↗
                </a>
              </div>
              <p
                className="stat-number risk"
                data-count="52.3"
                data-decimals="1"
                data-suffix="%"
              >
                52,3%
              </p>
              <h3>
                Mais da metade do valor aceito não voltou porque a conta já
                estava vazia.
              </h3>
              <p className="source-note">Dados abertos do BCB · 2025.</p>
            </article>
            <article className="stat-card glass reveal">
              <div className="card-top">
                <span>CONTAS LARANJA</span>
                <a href="#fonte-3" aria-label="Fonte 3: Serasa Experian">
                  [3] ↗
                </a>
              </div>
              <p className="stat-number compact">
                2,6 mi <span>· 3,2%</span>
              </p>
              <h3>
                2,6 milhões de perfis podem ser contas laranja. Só 3,2% foram
                detectados.
              </h3>
              <p className="source-note">
                Serasa Experian · mar/2026.{" "}
                <strong>
                  Estimativa de uma empresa, não de órgão público.
                </strong>
              </p>
            </article>
          </div>
        </section>

        <section
          className="section container final-section"
          id="para-times"
          aria-labelledby="teams-title"
        >
          <div className="final-cta glass spotlight reveal">
            <span className="eyebrow pill">
              <i aria-hidden="true" /> PILOTOS ABERTOS
            </span>
            <h2 id="teams-title">
              Para times de fraude
              <br />
              <span className="gradient-text">e pós-golpe.</span>
            </h2>
            <p>
              Começamos por fintechs e instituições de pagamento, que enviaram
              metade das transações Pix em 2025{" "}
              <SourceRef n={9} label="Fonte 9: Relatório Anual do SPI 2025" />.
              Buscamos 2 ou 3 delas para pilotos.
            </p>
            <div className="cta-actions">
              <Link className="button" to="/cadastro">
                Cadastrar <span aria-hidden="true">→</span>
              </Link>
              <Link className="text-link" to="/login">
                Já tenho conta · Entrar
              </Link>
              <a
                className="text-link"
                href={PILOT_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                Conversar sobre um piloto <span aria-hidden="true">↗</span>
              </a>
            </div>
            <p className="cta-note">
              A conversa sobre piloto abre no GitHub · não envie dados de
              vítimas.
            </p>
          </div>
        </section>

        <section
          className="section container sources-section"
          id="fontes"
          aria-labelledby="sources-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">FONTES</p>
            <h2 id="sources-title">
              Fontes e limites{" "}
              <span className="muted">de cada número.</span>
            </h2>
            <p>
              Todo número desta página tem fonte. O que é exemplo vem com o selo
              “dados fictícios da demo”.
            </p>
          </div>
          <details className="sources-details" ref={sources}>
            <summary className="sources-summary">Ver as 13 fontes</summary>
          <ol className="sources-list">
            <li id="fonte-1">
              <span className="source-index">01</span>
              <div>
                <h3>
                  <a
                    href="https://dadosabertos.bcb.gov.br/dataset/pix/resource/7eb5efdd-d4dd-47da-a74a-d93ce68ea185"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    BCB · Estatísticas de suspeitas de fraudes no Pix (MED) ↗
                  </a>
                </h3>
                <p>
                  Dados abertos, soma mensal de 2025. R$ 696 mi / R$ 7,77 bi ≈
                  8,96%; 52,3% sem saldo; 22,2 mi de contestações e 3,93 mi
                  aceitas. O MED inclui falha operacional.
                </p>
              </div>
            </li>
            <li id="fonte-2">
              <span className="source-index">02</span>
              <div>
                <h3>
                  Caso de treinamento do Banco Central · referência pendente
                </h3>
                <p>
                  Intervalo de 2 a 4 minutos transcrito por artigo acadêmico,
                  conforme a especificação do projeto. O título e o link do
                  artigo não foram fornecidos nem confirmados. Um caso, não uma
                  média.
                </p>
              </div>
            </li>
            <li id="fonte-3">
              <span className="source-index">03</span>
              <div>
                <h3>
                  <a
                    href="https://www.serasaexperian.com.br/sala-de-imprensa/prevencao-a-fraude/contas-laranja-potenciais-crescem-mais-de-60-em-dois-anos-no-brasil-aponta-estudo-da-serasa-experian/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Serasa Experian · Potenciais contas laranja, mar/2026 ↗
                  </a>
                </h3>
                <p>
                  2,6 milhões de perfis com indícios; 3,2% detectados.
                  Estimativa de uma empresa, não de órgão público.
                </p>
              </div>
            </li>
            <li id="fonte-4">
              <span className="source-index">04</span>
              <div>
                <h3>
                  <a
                    href="https://sbtnews.sbt.com.br/noticia/brasil/golpe-no-pix-9-em-cada-10-reembolsos-sao-negados"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    SBT News · Dados do BCB, jan–abr/2026 ↗
                  </a>
                </h3>
                <p>
                  90,3% de pedidos negados. A reportagem também explica o prazo
                  de 80 dias para contestar.
                </p>
              </div>
            </li>
            <li id="fonte-5">
              <span className="source-index">05</span>
              <div>
                <h3>
                  <a
                    href="https://www.estadao.com.br/economia/prejuizo-cresce-fraudes-pix-entenda/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Estadão · BCB via Lei de Acesso à Informação ↗
                  </a>
                </h3>
                <p>
                  R$ 4,9 bilhões fraudados no Pix em 2024. Valor fraudado não
                  equivale à perda das instituições.
                </p>
              </div>
            </li>
            <li id="fonte-6">
              <span className="source-index">06</span>
              <div>
                <h3>
                  <a
                    href="https://www.serpro.gov.br/menu/noticias/noticias-2026/cinco-habitos-seguranca-digital"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    FBSP · Pesquisa e Anuário 2026, citados pelo Serpro ↗
                  </a>
                </h3>
                <p>
                  15,8% e 26,3 milhões: pesquisa autodeclarada, mar/2026.
                  346.753 registros eletrônicos em 2025, +20,6%: Anuário, com
                  cobertura incompleta por estado.
                </p>
              </div>
            </li>
            <li id="fonte-7">
              <span className="source-index">07</span>
              <div>
                <h3>
                  <a
                    href="https://risk.lexisnexis.com.br/about-us/press-room/press-release/20240620-true-cost-of-fraud-brazil"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    LexisNexis · O Real Custo da Fraude 2023 ↗
                  </a>
                </h3>
                <p>
                  Pesquisa com 54 respondentes no Brasil. Cada R$ 1 pode custar
                  até R$ 4,49 a instituições financeiras. Não é multiplicador
                  universal.
                </p>
              </div>
            </li>
            <li id="fonte-8">
              <span className="source-index">08</span>
              <div>
                <h3>
                  <a
                    href="https://bcb.gov.br/content/estabilidadefinanceira/pix/Forum_Pix_Plenaria/20260326-Forum_Pix.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    BCB · Fórum Pix, 26/03/2026 ↗
                  </a>
                </h3>
                <p>
                  Cronograma MED 2.0: 11/05/2026 é a produção com ampliação da
                  profundidade dos grafos. O uso obrigatório começou antes, em
                  02/02/2026.
                </p>
              </div>
            </li>
            <li id="fonte-9">
              <span className="source-index">09</span>
              <div>
                <h3>
                  <a
                    href="https://bcb.gov.br/content/estabilidadefinanceira/relatorios_SPI/relatorio_anual_spi_2025.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    BCB · Relatório Anual do SPI 2025 ↗
                  </a>
                </h3>
                <p>
                  Participação das instituições de pagamento nas transações
                  enviadas: 50%.
                </p>
              </div>
            </li>
            <li id="fonte-10">
              <span className="source-index">10</span>
              <div>
                <h3>
                  <a
                    href="https://www.bcb.gov.br/content/estabilidadefinanceira/pix/relatorio_de_gestao_pix/relatorio_gestao_pix_2026.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    BCB · Relatório de Gestão do Pix ↗
                  </a>
                </h3>
                <p>
                  926 participantes no fim de 2025. Participantes do Pix não são
                  sinônimo de participantes do SPI.
                </p>
              </div>
            </li>
            <li id="fonte-11">
              <span className="source-index">11</span>
              <div>
                <h3>
                  <a
                    href="https://braziljournal.com/tractian-vale-us-1-4-bi-e-vira-a-maior-empresa-de-ai-da-america-latina"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Brazil Journal · Valuation reportada da Enter ↗
                  </a>
                </h3>
                <p>
                  US$ 1,2 bilhão. Referência de IA em operações, não de tamanho
                  deste mercado. A Enter atua no contencioso.
                </p>
              </div>
            </li>
            <li id="fonte-12">
              <span className="source-index">12</span>
              <div>
                <h3>DICT e RC6 · recorte da pesquisa do projeto</h3>
                <p>
                  A ausência de telefone é limitada às fontes públicas
                  consultadas pelo time, não uma afirmação sobre todo o mercado.
                  A lista documental da RC6 não foi fornecida. Consulte também a{" "}
                  <a
                    href="https://www.bcb.gov.br/estabilidadefinanceira/pix"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    documentação pública do Pix no BCB ↗
                  </a>
                  .
                </p>
              </div>
            </li>
            <li id="fonte-13">
              <span className="source-index">13</span>
              <div>
                <h3>Estimativa do time · não é dado de mercado</h3>
                <p>
                  R$ 250 a 300 milhões/ano só com Pix no Brasil. Premissa
                  exploratória de R$ 5 a 15 por caso; depende do volume
                  elegível, adesão e preço. Não representa receita contratada.
                </p>
              </div>
            </li>
          </ol>
          </details>
        </section>
      </main>
      <footer className="footer container">
        <a
          className="brand"
          href="#inicio"
          aria-label="Lookout — voltar ao início"
        >
          <BrandLogo />
        </a>
        <p>
          Projeto do Hack IA Brasil · 2026.
          <br />
          Todos os exemplos usam dados fictícios da demo. Sem integração com
          sistemas do Banco Central.
        </p>
        <a className="back-top" href="#inicio">
          De volta ao topo <span aria-hidden="true">↑</span>
        </a>
      </footer>
    </div>
  );
}
