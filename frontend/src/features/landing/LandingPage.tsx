import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import "./landing.css";
import { ThemeToggle } from '../../theme/ThemeToggle';
import { useVisualEffects } from "./useVisualEffects";

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  useVisualEffects();

  useEffect(() => {
    document.title = "Lookout — Siga o golpista. Proteja a próxima vítima.";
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
            <svg viewBox="0 0 36 32" aria-hidden="true">
              <path d="m5 25 13-18 13 13" />
              <circle cx="5" cy="25" r="4" />
              <circle cx="18" cy="7" r="4" />
              <circle className="logo-light" cx="31" cy="20" r="4" />
            </svg>
            lookout<span className="brand-period">.</span>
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
            <a href="#problema">Problema</a>
            <a href="#lacuna">A lacuna</a>
            <a href="#como-funciona">Como funciona</a>
            <a href="#mercado">Mercado</a>
            <a href="#fontes">Fontes</a>
            <Link to="/login">Entrar</Link>
            <Link to="/cadastro">Criar conta</Link>
          </div>
          <ThemeToggle />
          <a className="button button-small nav-cta" href="#como-funciona">
            Ver como funciona <span aria-hidden="true">↗</span>
          </a>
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
              <i aria-hidden="true" /> Copiloto do caso pós-golpe Pix
            </span>
            <h1 id="hero-title">
              O Banco Central
              <br className="desktop-break" /> segue a conta.
              <br />
              <span className="gradient-text">
                A gente segue
                <br className="desktop-break" /> o golpista.
              </span>
            </h1>
            <p className="hero-description">
              O relato da vítima vira uma ficha. A ficha encontra outros casos.
              E o que parecia um golpe isolado revela a mesma operação.
            </p>
            <div className="hero-buttons">
              <Link className="button" to="/cadastro">
                Quero participar do piloto <span aria-hidden="true">→</span>
              </Link>
              <a className="text-link" href="#como-funciona">
                Conheça o Lookout <span aria-hidden="true">↗</span>
              </a>
              <a className="text-link" href="#problema">
                Entenda o problema <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className="hero-note">
              <span className="small-check" aria-hidden="true">
                ✓
              </span>{" "}
              Inteligência conectada. Decisão humana.
            </p>
          </div>
          <figure className="product-figure">
            <div className="product-window glass spotlight">
              <div className="window-toolbar">
                <span className="window-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>LOOKOUT / ANÁLISE DE CASO</span>
                <span className="live-label">
                  <i /> Ficha estruturada
                </span>
              </div>
              <div className="case-content">
                <div className="case-heading">
                  <div>
                    <span className="overline">
                      DE UM RELATO, UM INDICADOR.
                    </span>
                    <h2>As peças se conectam.</h2>
                  </div>
                  <span className="case-id">#LK-0050</span>
                </div>
                <div className="connection-alert">
                  <span className="connection-icon" aria-hidden="true">
                    ⌁
                  </span>
                  <p>
                    Ligado a <strong>1 caso em outro cliente</strong>
                    <br />
                    pelo telefone{" "}
                    <span className="mono">+55 83 9****-0050</span>
                  </p>
                  <span aria-hidden="true">↗</span>
                </div>
                <div className="case-fields">
                  <div className="field-panel">
                    <h3>
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d="M5 2H2c0 9 7 16 16 16v-3l-4-2-2 2-7-7 2-2z" />
                      </svg>
                      Contato
                    </h3>
                    <dl>
                      <div>
                        <dt>
                          Telefone <span>0,96</span>
                        </dt>
                        <dd className="mono">+55 83 9****-0050</dd>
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
                    <h3>
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <rect x="2" y="4" width="16" height="12" rx="3" />
                        <path d="M2 8h16M5 12h3" />
                      </svg>
                      Dinheiro
                    </h3>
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
                        <dd>Ontem, às 10h</dd>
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
                    <defs>
                      <linearGradient id="line-gradient">
                        <stop stopColor="#38E1FF" />
                        <stop offset="1" stopColor="#7C5CFF" />
                      </linearGradient>
                    </defs>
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
                      x="269"
                      y="126"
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
                    O analista tem a última palavra{" "}
                    <span aria-hidden="true">↗</span>
                  </span>
                </div>
              </div>
            </div>
            <figcaption>Ilustração com dados fictícios.</figcaption>
          </figure>
          <a className="scroll-cue" href="#problema">
            <span aria-hidden="true">↓</span> O problema vai além de uma
            transação
          </a>
        </section>

        <section
          className="section container"
          id="problema"
          aria-labelledby="problem-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">01 / O PROBLEMA EM QUATRO NÚMEROS</p>
            <h2 id="problem-title">
              O dinheiro some. Quase nada volta.
              <br />
              <span className="muted">
                É muita gente. E o golpista
                <br className="desktop-break" /> é o que se repete.
              </span>
            </h2>
          </div>
          <div className="stats-grid">
            <article className="stat-card glass spotlight reveal">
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
            <article className="stat-card glass spotlight reveal">
              <div className="card-top">
                <span>VELOCIDADE</span>
                <a href="#fonte-2" aria-label="Fonte 2: caso de treinamento">
                  [2] ↗
                </a>
              </div>
              <p className="stat-number cyan">
                2 a 4 <span>minutos</span>
              </p>
              <h3>
                Num caso de treinamento do Banco Central, o dinheiro passou de
                uma conta laranja para a seguinte em 2 a 4 minutos.
              </h3>
              <p className="source-note">
                Artigo acadêmico que transcreve o caso.{" "}
                <strong>Um caso, não uma média.</strong> Referência
                bibliográfica pendente.
              </p>
            </article>
            <article className="stat-card glass spotlight reveal">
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
            <article className="stat-card glass spotlight reveal">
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
          <div className="subsection-heading reveal">
            <h3>Tamanho e dor</h3>
            <p>O impacto não termina no valor transferido.</p>
          </div>
          <div className="pain-grid">
            <article className="small-stat glass reveal">
              <p className="small-number">
                22,2 mi{" "}
                <a href="#fonte-1" aria-label="Fonte 1">
                  [1]
                </a>
              </p>
              <h4>
                22,2 milhões de contestações no MED em 2025; 3,93 milhões
                aceitas.
              </h4>
              <p className="source-note">
                Dados abertos do BCB. Contestações no MED incluem falha
                operacional.
              </p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                90,3%{" "}
                <a href="#fonte-4" aria-label="Fonte 4">
                  [4]
                </a>
              </p>
              <h4>
                De jan a abr/2026, 90,3% dos pedidos foram negados: o analista
                filtra muito ruído.
              </h4>
              <p className="source-note">BCB, via SBT News.</p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                R$ 4,9 bi{" "}
                <a href="#fonte-5" aria-label="Fonte 5">
                  [5]
                </a>
              </p>
              <h4>Prejuízo com fraudes no Pix em 2024: R$ 4,9 bilhões.</h4>
              <p className="source-note">
                BCB via Lei de Acesso à Informação · Estadão.{" "}
                <strong>Mede o valor fraudado, não a perda do banco.</strong>
              </p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                15,8%{" "}
                <a href="#fonte-6" aria-label="Fonte 6">
                  [6]
                </a>
              </p>
              <h4>
                15,8% dos brasileiros com 16+ (26,3 milhões) disseram ter caído
                num golpe no último ano.
              </h4>
              <p className="source-note">
                FBSP · pesquisa de mar/2026. <strong>Autodeclarado.</strong>
              </p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                346.753{" "}
                <a href="#fonte-6" aria-label="Fonte 6">
                  [6]
                </a>
              </p>
              <h4>346.753 estelionatos por meio eletrônico em 2025, +20,6%.</h4>
              <p className="source-note">
                Anuário do FBSP.{" "}
                <strong>
                  Subestimado: nem todo estado separa o recorte eletrônico.
                </strong>
              </p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                R$ 4,49{" "}
                <a href="#fonte-7" aria-label="Fonte 7">
                  [7]
                </a>
              </p>
              <h4>
                Cada R$ 1 de fraude pode custar até R$ 4,49 a uma instituição
                financeira.
              </h4>
              <p className="source-note">
                LexisNexis · 2023. Pesquisa com 54 respondentes no Brasil.
              </p>
            </article>
          </div>
        </section>

        <section
          className="section gap-section"
          id="lacuna"
          aria-labelledby="gap-title"
        >
          <div className="container">
            <div className="section-heading reveal">
              <p className="eyebrow">02 / A LACUNA</p>
              <h2 id="gap-title">
                A conta muda.
                <br />
                <span className="gradient-text">O roteiro continua.</span>
              </h2>
              <p>
                Rastrear o dinheiro é essencial. Reconhecer quem repete o golpe
                é o próximo passo.
              </p>
            </div>
            <div className="three-grid">
              <article className="feature-card glass spotlight reveal">
                <span className="feature-icon" aria-hidden="true">
                  ⌁
                </span>
                <h3>Sem telefone</h3>
                <p>
                  Nas fontes públicas que consultamos, nem o DICT nem a RC6 têm
                  o telefone do golpista como campo.
                </p>
                <a className="source-link" href="#fonte-12">
                  Documentação pública [12] ↗
                </a>
              </article>
              <article className="feature-card glass spotlight reveal">
                <span className="feature-icon" aria-hidden="true">
                  ◷
                </span>
                <h3>O contraste do tempo</h3>
                <p>
                  O dinheiro sai em minutos. O prazo para contestar é de 80
                  dias.
                </p>
                <a className="source-link" href="#fonte-4">
                  Prazo do MED [4] ↗
                </a>
              </article>
              <article className="feature-card glass spotlight reveal">
                <span className="feature-icon" aria-hidden="true">
                  ↗
                </span>
                <h3>MED 2.0 é recente</h3>
                <p>
                  O MED 2.0 entrou em produção em 11/05/2026. O rastreio do
                  dinheiro virou infraestrutura do BC. O contato ficou sem dono.
                </p>
                <a className="source-link" href="#fonte-8">
                  Fórum Pix · BCB, 26/03/2026 [8] ↗
                </a>
              </article>
            </div>
            <div className="comparison glass reveal">
              <div>
                <span className="overline">
                  INFRAESTRUTURA DO BANCO CENTRAL
                </span>
                <h3>Segue a conta.</h3>
                <p>Transação → conta → caminho do dinheiro</p>
              </div>
              <span className="comparison-plus" aria-label="complementa">
                +
              </span>
              <div className="comparison-lookout">
                <span className="overline">LOOKOUT</span>
                <h3>Segue o golpista.</h3>
                <p>Relato → contato + roteiro → casos conectados</p>
              </div>
            </div>
            <p className="comparison-note reveal">
              Não substituímos o MED nem o DICT: complementamos com o lado que
              eles não cobrem.
            </p>
          </div>
        </section>

        <section
          className="section container"
          id="como-funciona"
          aria-labelledby="how-title"
        >
          <div className="section-heading split-heading reveal">
            <div>
              <p className="eyebrow">03 / COMO FUNCIONA</p>
              <h2 id="how-title">
                Do relato solto.
                <br />
                <span className="muted">À inteligência conectada.</span>
              </h2>
            </div>
            <p>
              A vítima conta do jeito dela.
              <br />O Lookout organiza. O analista decide.
            </p>
          </div>
          <div className="steps">
            <article className="step glass reveal">
              <div className="step-copy">
                <span className="step-number">01</span>
                <h3>
                  O relato chega.
                  <br />
                  Sem formulário perfeito.
                </h3>
                <p>
                  A história vem como a vítima conseguiu contar. Com
                  abreviações, incertezas e informações espalhadas.
                </p>
              </div>
              <div className="step-visual narrative">
                <span className="overline">
                  <i className="status-dot" aria-hidden="true" /> RELATO
                  RECEBIDO
                </span>
                <blockquote>
                  “me ligaram de um 83 9981 alguma coisa dizendo que eram do
                  banco, que meu cartão tava sendo usado em SP, aí mandei 2 mil
                  pra uma chave que era um email esquisito”
                </blockquote>
                <span className="source-note">
                  Exemplo fictício · trecho incompleto, como na vida real.
                </span>
              </div>
            </article>
            <article className="step glass reveal">
              <div className="step-copy">
                <span className="step-number">02</span>
                <h3>
                  A IA organiza.
                  <br />O analista confere.
                </h3>
                <p>
                  A IA devolve uma ficha estruturada, cada campo com grau de
                  certeza. O que não está claro continua sinalizado, nunca
                  inventado.
                </p>
              </div>
              <div className="step-visual extraction">
                <span className="overline">
                  FICHA ESTRUTURADA / EXEMPLO FICTÍCIO
                </span>
                <div>
                  <span>Canal</span>
                  <strong>Ligação</strong>
                  <span className="certainty">0,98</span>
                </div>
                <div>
                  <span>Golpe</span>
                  <strong>Falsa central</strong>
                  <span className="certainty">0,94</span>
                </div>
                <div>
                  <span>Valor</span>
                  <strong>R$ 2.000,00</strong>
                  <span className="certainty">0,96</span>
                </div>
                <div>
                  <span>Telefone</span>
                  <strong className="uncertain">Incompleto</strong>
                  <span className="uncertain">Conferir</span>
                </div>
                <p className="review-note">
                  <span aria-hidden="true">✓</span> Revisão humana antes de
                  qualquer ação
                </p>
              </div>
            </article>
            <article className="step glass reveal">
              <div className="step-copy">
                <span className="step-number">03</span>
                <h3>
                  O caso encontra
                  <br />o que se repete.
                </h3>
                <p>
                  O caso se liga aos outros do mesmo golpista pelo mesmo número
                  ou chave, inclusive em outra instituição, e pelo roteiro
                  parecido com IA.
                </p>
              </div>
              <div className="step-visual connections">
                <span className="overline">
                  UMA OPERAÇÃO, DIFERENTES SINAIS
                </span>
                <div>
                  <span className="signal-icon" aria-hidden="true">
                    ⌁
                  </span>
                  <p>
                    <strong>Mesmo telefone ou chave</strong>
                    <br />
                    Conexão por indicador em comum
                  </p>
                  <span className="signal-check" aria-hidden="true">
                    ✓
                  </span>
                </div>
                <div>
                  <span className="signal-icon violet" aria-hidden="true">
                    ✧
                  </span>
                  <p>
                    <strong>Novo número. Mesmo roteiro.</strong>
                    <br />
                    Conexão por similaridade com IA
                  </p>
                  <span className="signal-check" aria-hidden="true">
                    ✓
                  </span>
                </div>
                <p className="source-note">
                  Indícios para investigação, não prova de autoria.
                </p>
              </div>
            </article>
          </div>
          <aside className="ai-note glass reveal">
            <span className="ai-symbol" aria-hidden="true">
              ✧
            </span>
            <div>
              <h3>Por que só com IA</h3>
              <p>
                Sem IA, seria um formulário preenchido à mão, que só liga casos
                com o número idêntico. Com IA, o relato vira ficha sozinho, e o
                mesmo golpe escrito de jeitos diferentes é reconhecido.
              </p>
            </div>
          </aside>
        </section>

        <section
          className="section principles-section container"
          aria-labelledby="principles-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">04 / COMO OPERAMOS</p>
            <h2 id="principles-title">
              Mais inteligência.
              <br />
              <span className="muted">Sem atalhos na confiança.</span>
            </h2>
          </div>
          <div className="principles-grid">
            <article className="principle reveal">
              <span aria-hidden="true">01 /</span>
              <h3>O analista decide</h3>
              <p>
                A IA prepara os indícios. A instituição revisa, aprova e atua.
                Nenhuma chave é marcada automaticamente.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">02 /</span>
              <h3>Sem acesso por fora</h3>
              <p>
                Não somos participantes do Pix e não acessamos sistemas
                fechados. A instituição usa seus próprios canais.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">03 /</span>
              <h3>Dado do cliente</h3>
              <p>
                O cliente é dono do dado bruto. Conectar indicadores não
                significa compartilhar relatos ou dados das vítimas entre
                instituições.
              </p>
            </article>
            <article className="principle reveal">
              <span aria-hidden="true">04 /</span>
              <h3>Não somos canal da vítima</h3>
              <p>
                O Lookout apoia a equipe da instituição. O atendimento e a
                contestação continuam com a instituição da vítima.
              </p>
            </article>
          </div>
        </section>

        <section
          className="section container"
          id="mercado"
          aria-labelledby="market-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">05 / MERCADO</p>
            <h2 id="market-title">
              Começamos onde
              <br />
              <span className="gradient-text">a urgência já existe.</span>
            </h2>
            <p>
              Fintechs e instituições de pagamento. O caso pós-golpe como ponto
              de partida.
            </p>
          </div>
          <div className="market-grid">
            <article className="small-stat glass reveal">
              <p className="small-number">
                50%{" "}
                <a href="#fonte-9" aria-label="Fonte 9">
                  [9]
                </a>
              </p>
              <h3>
                As instituições de pagamento enviaram metade das transações Pix
                em 2025.
              </h3>
              <p className="source-note">Relatório do SPI 2025 · BCB.</p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number" data-count="926">
                926
              </p>
              <h3>926 participantes do Pix no fim de 2025.</h3>
              <p className="source-note">
                Relatório de Gestão do Pix · BCB.{" "}
                <a href="#fonte-10" aria-label="Fonte 10">
                  [10] ↗
                </a>
              </p>
            </article>
            <article className="small-stat glass reveal">
              <p className="small-number">
                US$ 1,2 bi{" "}
                <a href="#fonte-11" aria-label="Fonte 11">
                  [11]
                </a>
              </p>
              <h3>
                A Enter, IA para operações de massa de bancos no Brasil, foi
                avaliada em US$ 1,2 bi.
              </h3>
              <p className="source-note">
                Imprensa · InfoMoney e Brazil Journal.{" "}
                <strong>
                  Valuation reportada; a Enter atua no contencioso, depois do
                  golpe.
                </strong>
              </p>
            </article>
            <article className="small-stat glass estimate reveal">
              <span className="estimate-label">Estimativa do time</span>
              <p className="small-number">
                R$ 250 a 300 <span>mi/ano</span>
              </p>
              <h3>
                Estimamos R$ 250 a 300 milhões por ano só com Pix no Brasil.
              </h3>
              <p className="source-note">
                Premissa: R$ 5 a 15 por caso. Não é dado de mercado.{" "}
                <a href="#fonte-13" aria-label="Fonte 13: premissas do time">
                  [13] ↗
                </a>
              </p>
            </article>
          </div>
          <div className="business-model glass reveal">
            <div>
              <span className="overline">PARA QUEM</span>
              <h3>Quem cuida do pós-golpe.</h3>
              <p>Times de fraude de fintechs e instituições de pagamento.</p>
            </div>
            <div>
              <span className="overline">MODELO</span>
              <h3>Valor ligado ao resultado.</h3>
              <p>
                Por caso processado + bônus sobre a melhora em relação a uma
                linha de base.
              </p>
            </div>
            <div>
              <span className="overline">EXPANSÃO</span>
              <h3>O mesmo padrão, além do Pix.</h3>
              <p>Operadoras, outros meios de pagamento e América Latina.</p>
            </div>
          </div>
        </section>

        <section
          className="section container final-section"
          aria-labelledby="pilot-title"
        >
          <div className="final-cta glass spotlight reveal">
            <span className="eyebrow pill">
              <i aria-hidden="true" /> EM BUSCA DE PARCEIROS DE PILOTO
            </span>
            <h2 id="pilot-title">
              A primeira vítima
              <br />
              deveria proteger
              <br />
              <span className="gradient-text">as próximas.</span>
            </h2>
            <p>
              Buscamos 2 ou 3 fintechs para pilotos que meçam o tempo até o
              indicador e a segunda vítima evitada.
            </p>
            <div className="cta-actions">
              <Link className="button" to="/cadastro">
                Quero participar do piloto <span aria-hidden="true">→</span>
              </Link>
              <a
                className="text-link"
                href="https://github.com/PMGmenegon/Lookout/issues/new?title=Interesse%20em%20piloto%20Lookout&amp;body=Ol%C3%A1!%20Tenho%20interesse%20em%20conversar%20sobre%20um%20piloto%20do%20Lookout.%0A%0AInstitui%C3%A7%C3%A3o%3A%20%0AContato%20profissional%3A%20"
                target="_blank"
                rel="noopener noreferrer"
              >
                Vamos conversar sobre um piloto <span aria-hidden="true">↗</span>
              </a>
            </div>
            <p className="cta-note">
              Abre uma conversa no GitHub · não envie dados de vítimas.
            </p>
          </div>
        </section>

        <section
          className="section container sources-section"
          id="fontes"
          aria-labelledby="sources-title"
        >
          <div className="section-heading reveal">
            <p className="eyebrow">06 / FONTES</p>
            <h2 id="sources-title">
              Transparência também
              <br />
              <span className="muted">faz parte do produto.</span>
            </h2>
            <p>Dados, contextos e limites por trás de cada número.</p>
          </div>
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
        </section>
      </main>
      <footer className="footer container">
        <a
          className="brand"
          href="#inicio"
          aria-label="Lookout — voltar ao início"
        >
          <svg viewBox="0 0 36 32" aria-hidden="true">
            <path d="m5 25 13-18 13 13" />
            <circle cx="5" cy="25" r="4" />
            <circle cx="18" cy="7" r="4" />
            <circle className="logo-light" cx="31" cy="20" r="4" />
          </svg>
          lookout<span className="brand-period">.</span>
        </a>
        <p>
          Projeto do Hack IA Brasil · 2026.
          <br />
          Exemplos com dados fictícios. Sem integração com sistemas do Banco
          Central.
        </p>
        <a className="back-top" href="#inicio">
          De volta ao topo <span aria-hidden="true">↑</span>
        </a>
      </footer>
    </div>
  );
}
