import { useEffect, useRef } from 'react';
import { isMotionPaused, subscribeMotion } from './authMotion';
import { buildGraph, drawFrame, makePulses, readScenePalette, rng, stepPulses, type Rect, type SceneGraph } from './sceneGraph';
import './AuthScene.css';

type Tone = 'teal' | 'cyan' | 'mint';

interface Panel {
  tone: Tone;
  overline: string;
  value: string;
  /** Destaque à direita do valor (ex.: similaridade). */
  metric?: string;
  caption?: string;
  /** 0–1: barra opcional. */
  progress?: number;
  /** Posição na tela: lado e ordem (2 = some em telas menores). */
  slot: 'l1' | 'l2' | 'r1' | 'r2';
}

// Exemplos FICTÍCIOS de como o produto apresenta sinais. Não são dados reais.
const PANELS: Panel[] = [
  { slot: 'l1', tone: 'teal', overline: 'Vínculo', value: 'Caso #a1b2c3', caption: 'ligado por telefone · Fintech B' },
  { slot: 'r1', tone: 'cyan', overline: 'Similaridade', value: 'Roteiro parecido', metric: '0,87', progress: 0.87 },
  { slot: 'l2', tone: 'mint', overline: 'Quadrilha GD', value: '3 casos · 2 instituições' },
  { slot: 'r2', tone: 'teal', overline: 'Tempo até o indicador', value: '4 min', caption: 'do relato ao alerta' },
];


const toRect = (r: DOMRect): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });

/** Textos do entorno que a rede contorna (marca, links e selos da barra, frase, faixa). */
const TEXT_SELECTORS = '.auth__home, .auth__bar-end > *, .auth__pitch, .auth__pitch-text, .auth-ticker';

/**
 * Cena de fundo das telas de autenticação: rede de conexões em canvas de tela
 * cheia e mini-painéis ancorados a nós do grafo. Puramente decorativa
 * (aria-hidden, sem eventos de ponteiro, fora da ordem de Tab).
 */
export function AuthScene() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    // jsdom (testes) não implementa canvas: nada a desenhar.
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(pointer: fine)');
    const rand = rng(0x5eed);

    let W = 0;
    let H = 0;
    let graph: SceneGraph | null = null;
    let pulses: ReturnType<typeof makePulses> = [];
    let raf = 0;
    let last = 0;
    let time = 0;
    let debounce = 0;
    // Parallax: alvo (ponteiro) e valor suavizado, de -1 a 1.
    let tx = 0;
    let ty = 0;
    let mx = 0;
    let my = 0;

    // Celular (< 768): rede estática. Lá a faixa (com o botão de pausa) some,
    // então não haveria como pausar o movimento (WCAG 2.2.2).
    const moving = () => !reduced.matches && W >= 768;
    // Pausado pelo botão: o loop para e o último quadro fica na tela.
    const animating = () => moving() && !document.hidden && !isMotionPaused();

    const render = () => {
      if (!graph) return;
      drawFrame(ctx, graph, W, H, { time, animate: moving(), halo: W >= 768, mx, my }, pulses, palette);
    };

    const page = root.closest('.auth') ?? root;
    let palette = readScenePalette(page);

    // Medições só aqui (montagem, resize com debounce, ResizeObserver), nunca no loop.
    // A cena cobre a página inteira (não só a viewport): com cartão alto e
    // rolagem, rede, painéis e cartão continuam alinhados.
    const build = () => {
      palette = readScenePalette(page);
      const origin = root.getBoundingClientRect();
      W = origin.width;
      H = origin.height;
      if (!W || !H) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const local = (el: Element): Rect => {
        const r = toRect(el.getBoundingClientRect());
        return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
      };
      const visible = (el: Element) => el.getClientRects().length > 0;

      const cardEl = page.querySelector('.auth__card');
      const card = cardEl ? local(cardEl) : null;
      const panels = Array.from(root.querySelectorAll<HTMLElement>('.auth-panel'))
        .filter(visible)
        .map((el) => ({ ...local(el), rgb: palette[el.dataset.tone as Tone] }));
      // Textos do entorno: a rede não passa por baixo deles.
      const texts = Array.from(page.querySelectorAll(TEXT_SELECTORS)).filter(visible).map(local);

      graph = buildGraph(W, H, card, panels, texts);
      pulses = makePulses(graph, W >= 768 ? 6 : 3);
      start(); // a largura pode ter cruzado 768px (animada x estática)
    };

    const loop = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      time += dt;
      mx += (tx - mx) * 0.06;
      my += (ty - my) * 0.06;
      if (graph) stepPulses(graph, pulses, dt, rand);
      render();
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (animating()) raf = requestAnimationFrame(loop);
      else render();
    };

    const scheduleBuild = () => {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(build, 150);
    };

    const onPointer = (e: PointerEvent) => {
      if (!finePointer.matches || reduced.matches) return;
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
    };

    build();
    const themeObserver = new MutationObserver(build);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    window.addEventListener('resize', scheduleBuild);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', start);
    reduced.addEventListener('change', start);
    const unsubscribeMotion = subscribeMotion(start);

    // A página e o cartão mudam de altura (erros, tela de sucesso); painéis e
    // frase, quando as fontes carregam.
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleBuild);
      ro.observe(root);
      page.querySelectorAll('.auth__card, .auth-panel, .auth__aside').forEach((el) => ro?.observe(el));
    }

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(debounce);
      window.removeEventListener('resize', scheduleBuild);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', start);
      reduced.removeEventListener('change', start);
      unsubscribeMotion();
      ro?.disconnect();
      themeObserver.disconnect();
    };
  }, []);

  return (
    <div ref={rootRef} className="auth-scene" aria-hidden="true">
      <canvas ref={canvasRef} className="auth-scene__canvas" />
      {PANELS.map((p) => (
        <div key={p.slot} className={`auth-panel auth-panel--${p.slot} auth-panel--${p.tone}`} data-tone={p.tone}>
          <p className="auth-panel__overline">{p.overline}</p>
          <p className="auth-panel__value">
            <span>{p.value}</span>
            {p.metric && <span className="auth-panel__metric">{p.metric}</span>}
          </p>
          {p.caption && <p className="auth-panel__caption">{p.caption}</p>}
          {p.progress !== undefined && (
            <div className="auth-panel__bar">
              <span style={{ width: `${Math.round(p.progress * 100)}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
