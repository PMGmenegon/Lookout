/* Rede de conexões da cena de autenticação: geração (determinística) e desenho
   em canvas 2D. Nada aqui toca o DOM além do canvas recebido. */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Camadas: 0 = fundo, 1 = meio (ciano), 2 = hub (verde-água). */
type Layer = 0 | 1 | 2;

export interface Anchor {
  /** Índice do nó-âncora no grafo. */
  node: number;
  /** Cor do tom do painel ("r, g, b"). */
  rgb: string;
  /** Ponto fixo na borda do mini-painel (coordenadas da viewport). */
  px: number;
  py: number;
}

export interface SceneGraph {
  n: number;
  bx: Float32Array; // posição base
  by: Float32Array;
  x: Float32Array; // posição no quadro atual (reaproveitada)
  y: Float32Array;
  layer: Uint8Array;
  /** 0–1: 0 colado ao cartão (zona de respiro), 1 longe dele. */
  fade: Float32Array;
  phase: Float32Array;
  amp: Float32Array;
  /** Frequência angular da deriva (período de 14 a 26 s). */
  freq: Float32Array;
  /** Pares [a, b] de arestas. */
  edges: Uint16Array;
  /** Arestas agrupadas por camada × nível de fade, para um stroke por grupo. */
  edgeBuckets: number[][];
  nodeBuckets: number[][];
  hubs: number[];
  adjacency: number[][];
  /** Caminho detectado: nós em ordem, da esquerda para a direita. */
  path: number[];
  pathLength: number;
  /** Área (cartão + margem) onde o caminho não é desenhado, quando passa por trás dele. */
  pathClip: Rect | null;
  anchors: Anchor[];
  /** Arestas por onde os pulsos podem viajar (meio/hub). */
  travel: number[];
  /** 1 se a aresta está em `travel` (consulta rápida no loop). */
  canTravel: Uint8Array;
}

const FADE_LEVELS = 4;

// ---------- RNG semeado (mulberry32): mesmo grafo para a mesma tela ----------
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function distToRect(x: number, y: number, r: Rect) {
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

function inside(x: number, y: number, r: Rect, pad = 0) {
  return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
}

function segmentHitsRect(ax: number, ay: number, bx: number, by: number, r: Rect) {
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    if (inside(ax + (bx - ax) * t, ay + (by - ay) * t, r)) return true;
  }
  return false;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Monta o grafo para uma área W×H (a página). `card` é o cartão do formulário
 * (zona de respiro); `panels` são os mini-painéis a ancorar; `texts` são os
 * textos do entorno (barra, frase, faixa): sem nós embaixo, e nem o caminho
 * detectado nem os pulsos passam por eles.
 */
export function buildGraph(
  W: number,
  H: number,
  card: Rect | null,
  panels: Array<Rect & { rgb: string }>,
  texts: Rect[] = [],
): SceneGraph {
  const rand = rng(0x10c0);
  const desktop = W >= 1024;

  // Densidade por área: ~120 nós em 1440×900; no celular, mais esparsa.
  const target = Math.max(40, Math.min(120, Math.round((W * H) / 11000)));
  const cols = Math.max(3, Math.round(Math.sqrt((target * W) / H)));
  const rows = Math.max(3, Math.round(target / cols));
  // A grade passa um pouco das bordas: as arestas chegam até o canto da tela.
  const ox = -24;
  const oy = -24;
  const cw = (W + 48) / cols;
  const ch = (H + 48) / rows;

  const pad = desktop ? 40 : W >= 768 ? 24 : 0;
  const breath = card
    ? { left: card.left - pad, top: card.top - pad, right: card.right + pad, bottom: card.bottom + pad }
    : null;
  const falloff = desktop ? 220 : 80;
  // Os painéis também contam: a rede (e o caminho) não somem atrás deles.
  const textZones = [...texts, ...panels].map((t) => ({
    left: t.left - 10,
    top: t.top - 10,
    right: t.right + 10,
    bottom: t.bottom + 10,
  }));
  const underText = (x: number, y: number) => textZones.some((t) => inside(x, y, t));
  const crossesText = (ax: number, ay: number, bx: number, by: number) =>
    textZones.some((t) => segmentHitsRect(ax, ay, bx, by, t));

  const xs: number[] = [];
  const ys: number[] = [];
  const fades: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = ox + (c + 0.15 + rand() * 0.7) * cw;
      const y = oy + (r + 0.15 + rand() * 0.7) * ch;
      const keep = rand();
      if (underText(x, y)) continue;
      let fade = 1;
      if (card && breath) {
        if (inside(x, y, breath)) continue; // sob o cartão ou colado a ele
        fade = smooth(Math.min(1, distToRect(x, y, breath) / falloff));
        // Rarefaz perto do cartão: quanto mais perto, maior a chance de sumir.
        if (keep > 0.35 + 0.65 * fade) continue;
      }
      xs.push(x);
      ys.push(y);
      fades.push(fade);
    }
  }

  // Corredor sob o cartão: nós espaçados entre o cartão e a faixa do rodapé,
  // para o caminho detectado contornar o cartão por baixo (a zona de respiro
  // deixaria esse trecho vazio). Só quando há altura para isso.
  if (card && W >= 768) {
    const top = card.bottom + 24;
    const bottom = H - 36 - 12; // acima da faixa de eventos
    if (bottom - top >= 24) {
      const yc = (top + bottom) / 2;
      const amp = Math.min(6, (bottom - top) / 4);
      const seed = (cx: number, cy: number) => {
        if (cx < 8 || cx > W - 8 || underText(cx, cy)) return;
        xs.push(cx);
        ys.push(cy);
        fades.push(0.6);
      };
      for (let x = card.left - 100; x <= card.right + 100; x += 90) {
        seed(x + (rand() - 0.5) * 30, yc + (rand() - 0.5) * 2 * amp);
      }
      // "Pernas" nas laterais: ligam o corredor ao resto da rede quando o
      // cartão ocupa quase toda a altura (ex.: 1024×768).
      const legTop = card.top + (card.bottom - card.top) * 0.35;
      for (let y = yc - 85; y >= legTop; y -= 85) {
        seed(card.left - 80 + (rand() - 0.5) * 16, y);
        seed(card.right + 80 + (rand() - 0.5) * 16, y);
      }
    }
  }

  // Hubs: amostragem do ponto mais distante entre os nós longe do cartão.
  // Hubs livres; os painéis acrescentam os seus (âncoras): ~7 no total no desktop.
  const hubCount = 3;
  const hubs: number[] = [];
  const candidates = xs.map((_, i) => i).filter((i) => fades[i] > 0.75 && xs[i] > 16 && xs[i] < W - 16 && ys[i] > 72 && ys[i] < H - 48);
  if (candidates.length) {
    // Começa pelo mais à esquerda: garante um lado a lado para o caminho.
    let first = candidates[0];
    for (const i of candidates) if (xs[i] < xs[first]) first = i;
    hubs.push(first);
    while (hubs.length < hubCount && hubs.length < candidates.length) {
      let best = -1;
      let bestD = -1;
      for (const i of candidates) {
        if (hubs.includes(i)) continue;
        let d = Infinity;
        for (const h of hubs) d = Math.min(d, Math.hypot(xs[i] - xs[h], ys[i] - ys[h]));
        if (d > bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best < 0) break;
      hubs.push(best);
    }
  }

  // Âncoras dos mini-painéis: um hub novo ao lado de cada painel.
  const anchorSpecs: Array<{ px: number; py: number; rgb: string }> = [];
  for (const p of panels) {
    const leftSide = card ? p.right <= card.left : p.left < W / 2;
    const outer = leftSide ? p.left : W - p.right;
    let ax: number;
    let ay: number;
    let px: number;
    let py: number;
    if (outer >= 88) {
      // Espaço do lado de fora: âncora ao lado, na altura do painel.
      ax = leftSide ? p.left - 64 : p.right + 64;
      ay = p.top + (p.bottom - p.top) * 0.5 + 18;
      px = leftSide ? p.left : p.right;
      py = p.top + (p.bottom - p.top) * 0.5;
    } else {
      // Pouco espaço: âncora logo abaixo do painel, deslocada para fora.
      ax = leftSide ? p.left + 28 : p.right - 28;
      ay = p.bottom + 44;
      px = ax + (leftSide ? 10 : -10);
      py = p.bottom;
    }
    const hub = xs.length;
    xs.push(ax);
    ys.push(ay);
    fades.push(1);
    hubs.push(hub);
    anchorSpecs.push({ px, py, rgb: p.rgb });
  }

  const n = xs.length;
  const layer = new Uint8Array(n);
  for (let i = 0; i < n; i++) layer[i] = rand() < 0.24 ? 1 : 0;
  for (const h of hubs) layer[h] = 2;

  // Arestas: k vizinhos mais próximos, com alcance limitado.
  const maxLen = Math.hypot(cw, ch) * 1.7;
  const seen = new Set<number>();
  const edgeList: number[] = [];
  /** Arestas que passam sob texto: ficam no fundo, fora do caminho e dos pulsos. */
  const underTextEdge: boolean[] = [];
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  const addEdge = (a: number, b: number, behindCard = false) => {
    const key = a < b ? a * 4096 + b : b * 4096 + a;
    if (seen.has(key)) return;
    if (!behindCard && card && segmentHitsRect(xs[a], ys[a], xs[b], ys[b], card)) return;
    seen.add(key);
    underTextEdge.push(crossesText(xs[a], ys[a], xs[b], ys[b]));
    adjacency[a].push(edgeList.length / 2);
    adjacency[b].push(edgeList.length / 2);
    edgeList.push(a, b);
  };
  for (let i = 0; i < n; i++) {
    const k = layer[i] === 2 ? 4 : layer[i] === 1 ? 3 : 2;
    const near: Array<[number, number]> = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const d = Math.hypot(xs[i] - xs[j], ys[i] - ys[j]);
      if (d < maxLen) near.push([d, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (let m = 0; m < Math.min(k, near.length); m++) addEdge(i, near[m][1]);
  }

  // Caminho detectado: Dijkstra do hub mais à esquerda ao mais à direita.
  // Usa um grafo de roteamento próprio (qualquer par de nós próximos que não
  // cruze o cartão nem um texto), porque os k vizinhos sozinhos podem deixar a
  // rede partida em volta do cartão. As arestas do caminho entram no grafo.
  let path: number[] = [];
  let pathClip: Rect | null = null;
  const hubsByX = hubs.filter((h) => xs[h] > 0 && xs[h] < W).sort((a, b) => xs[a] - xs[b]);
  const lefts = hubsByX.filter((h) => xs[h] < W * 0.4).slice(0, 3);
  const rights = hubsByX.filter((h) => xs[h] > W * 0.6).reverse().slice(0, 3);
  if (lefts.length && rights.length) {
    const routeR = maxLen * 1.4;
    const route = (src: number, dst: number, behindCard: boolean) => {
      const clear = (a: number, b: number) =>
        (behindCard || !(card && segmentHitsRect(xs[a], ys[a], xs[b], ys[b], card))) &&
        !crossesText(xs[a], ys[a], xs[b], ys[b]);
      const dist = new Float64Array(n).fill(Infinity);
      const prev = new Int32Array(n).fill(-1);
      const done = new Uint8Array(n);
      dist[src] = 0;
      for (let iter = 0; iter < n; iter++) {
        let u = -1;
        for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || dist[i] < dist[u])) u = i;
        if (u < 0 || dist[u] === Infinity || u === dst) break;
        done[u] = 1;
        for (let v = 0; v < n; v++) {
          if (done[v]) continue;
          const d = Math.hypot(xs[u] - xs[v], ys[u] - ys[v]);
          if (d > (behindCard ? Infinity : routeR) || !clear(u, v)) continue;
          // Prefere nós do meio e hubs, longe do cartão e na metade de baixo
          // (contorna o cartão por baixo); evita a faixa da barra do topo. O
          // expoente favorece vários saltos curtos a um salto longo.
          const w =
            d ** 1.3 *
            (layer[v] === 0 ? 1.4 : 1) *
            (1.6 - 0.6 * fades[v]) *
            (2.2 - 1.6 * Math.min(1, ys[v] / H)) *
            (ys[v] < 96 ? 3 : 1);
          if (dist[u] + w < dist[v]) {
            dist[v] = dist[u] + w;
            prev[v] = u;
          }
        }
      }
      const found: number[] = [];
      if (prev[dst] >= 0) for (let v = dst; v >= 0; v = prev[v]) found.unshift(v);
      return found;
    };
    // Tenta os hubs mais à esquerda × mais à direita, do par mais afastado ao
    // mais próximo. Sem rota em volta do cartão (cartão alto ou tela baixa),
    // o caminho passa por trás dele, recortado em volta do cartão (pathClip):
    // some antes da borda e reaparece do outro lado, sem "tocar" o formulário.
    let behindCard = false;
    search: for (const behind of [false, true]) {
      for (const src of lefts) {
        for (const dst of rights) {
          path = route(src, dst, behind);
          if (path.length >= 2) {
            behindCard = behind;
            break search;
          }
        }
      }
    }
    for (const v of path) if (layer[v] === 0) layer[v] = 1;
    for (let i = 1; i < path.length; i++) addEdge(path[i - 1], path[i], behindCard);
    if (behindCard && breath) pathClip = breath;
  }
  const edges = Uint16Array.from(edgeList);
  const edgeCount = edges.length / 2;
  let pathLength = 0;
  for (let i = 1; i < path.length; i++) pathLength += Math.hypot(xs[path[i]] - xs[path[i - 1]], ys[path[i]] - ys[path[i - 1]]);
  if (path.length < 2) path = [];

  // Agrupa nós e arestas por camada × nível de fade.
  const level = (f: number) => Math.min(FADE_LEVELS - 1, Math.floor(f * FADE_LEVELS));
  const nodeBuckets: number[][] = Array.from({ length: 3 * FADE_LEVELS }, () => []);
  for (let i = 0; i < n; i++) if (layer[i] !== 2) nodeBuckets[layer[i] * FADE_LEVELS + level(fades[i])].push(i);
  const edgeBuckets: number[][] = Array.from({ length: 2 * FADE_LEVELS }, () => []);
  const travel: number[] = [];
  const canTravel = new Uint8Array(edgeCount);
  for (let e = 0; e < edgeCount; e++) {
    const a = edges[e * 2];
    const b = edges[e * 2 + 1];
    const l = layer[a] > 0 && layer[b] > 0 && !underTextEdge[e] ? 1 : 0;
    edgeBuckets[l * FADE_LEVELS + level(Math.min(fades[a], fades[b]))].push(e);
    // Pulsos só longe do cartão: nenhum entra na zona de respiro.
    if (l === 1 && Math.min(fades[a], fades[b]) > 0.35) {
      travel.push(e);
      canTravel[e] = 1;
    }
  }

  const phase = new Float32Array(n);
  const amp = new Float32Array(n);
  const freq = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    phase[i] = rand() * Math.PI * 2;
    amp[i] = [2, 3, 4][layer[i]];
    freq[i] = (Math.PI * 2) / (14 + rand() * 12);
  }

  const anchors: Anchor[] = anchorSpecs.map((s, i) => ({ node: n - anchorSpecs.length + i, ...s }));

  return {
    n,
    bx: Float32Array.from(xs),
    by: Float32Array.from(ys),
    x: Float32Array.from(xs),
    y: Float32Array.from(ys),
    layer,
    fade: Float32Array.from(fades),
    phase,
    amp,
    freq,
    edges,
    edgeBuckets,
    nodeBuckets,
    hubs,
    adjacency,
    path,
    pathLength,
    pathClip,
    anchors,
    travel,
    canTravel,
  };
}

// ---------- Desenho ----------

export interface ScenePalette { bg: string; mist: string; cyan: string; teal: string; mint: string }

/** Read once on mount/theme change, never in the animation loop. */
export function readScenePalette(element: Element): ScenePalette {
  const css = getComputedStyle(element);
  const read = (name: string) => css.getPropertyValue(name).trim();
  return { bg: read('--lk-bg'), mist: read('--lk-mist'), cyan: read('--lk-cyan-500'),
    teal: read('--lk-teal-500'), mint: read('--lk-teal-300') };
}

/** Opacidade e raio por camada (antes do fade da zona de respiro). */
const EDGE_ALPHA = [0.05, 0.1];
const NODE_ALPHA = [0.16, 0.38];
const NODE_RADIUS = [1, 1.6];
/** Parallax máximo por camada (px): fundo, meio, frente. */
const PARALLAX = [2, 5, 9];

const fadeAlpha = (lvl: number) => 0.15 + 0.85 * ((lvl + 0.5) / FADE_LEVELS);

const PATH_STROKES: Array<[number, number]> = [
  [5, 0.04], // faixa larga, bem apagada (sem blur)
  [1.25, 0.3], // traço
];
const PATH_SPEED = 90; // px/s
const PATH_GAP = 6; // s entre passagens

export interface Pulse {
  edge: number;
  t: number; // 0–1 ao longo da aresta
  dir: 1 | -1;
  speed: number; // px/s
}

export function makePulses(g: SceneGraph, count: number): Pulse[] {
  const rand = rng(0xbeef);
  const pulses: Pulse[] = [];
  if (!g.travel.length) return pulses;
  for (let i = 0; i < count; i++) {
    pulses.push({
      edge: g.travel[Math.floor(rand() * g.travel.length)],
      t: rand(),
      dir: rand() < 0.5 ? 1 : -1,
      speed: 34 + rand() * 12, // ~40 px/s
    });
  }
  return pulses;
}

export interface FrameState {
  time: number; // s
  animate: boolean;
  /** Halo dos hubs (desligado no celular). */
  halo: boolean;
  /** Ponteiro normalizado (-1 a 1, já suavizado). */
  mx: number;
  my: number;
}

export function drawFrame(ctx: CanvasRenderingContext2D, g: SceneGraph, W: number, H: number, s: FrameState, pulses: Pulse[], palette: ScenePalette) {
  const { bg: BG, mist: MIST, cyan: CYAN, teal: TEAL } = palette;
  const { x, y, bx, by, layer, edges, path } = g;

  // Posições do quadro: deriva lenta + parallax por profundidade.
  for (let i = 0; i < g.n; i++) {
    const p = PARALLAX[layer[i] as Layer];
    const drift = s.animate ? g.amp[i] : 0;
    x[i] = bx[i] + Math.sin(s.time * g.freq[i] + g.phase[i]) * drift + s.mx * p;
    y[i] = by[i] + Math.cos(s.time * g.freq[i] * 0.8 + g.phase[i] * 1.3) * drift + s.my * p;
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  // Arestas (fundo e meio), um stroke por grupo.
  ctx.lineWidth = 1;
  for (let l = 0; l < 2; l++) {
    ctx.strokeStyle = l === 0 ? MIST : CYAN;
    for (let lvl = 0; lvl < FADE_LEVELS; lvl++) {
      const bucket = g.edgeBuckets[l * FADE_LEVELS + lvl];
      if (!bucket.length) continue;
      ctx.globalAlpha = EDGE_ALPHA[l] * fadeAlpha(lvl);
      ctx.beginPath();
      for (const e of bucket) {
        const a = edges[e * 2];
        const b = edges[e * 2 + 1];
        ctx.moveTo(x[a], y[a]);
        ctx.lineTo(x[b], y[b]);
      }
      ctx.stroke();
    }
  }

  // Caminho detectado: faixa larga bem apagada + traço verde-água. Se passa por
  // trás do cartão, é recortado em volta dele (até o fim do quadro).
  const clipPath = () => {
    const c = g.pathClip;
    if (!c) return;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.rect(c.left, c.top, c.right - c.left, c.bottom - c.top);
    ctx.clip('evenodd');
  };
  if (path.length > 1) {
    ctx.save();
    clipPath();
    ctx.strokeStyle = TEAL;
    ctx.lineJoin = 'round';
    for (const [w, a] of PATH_STROKES) {
      ctx.lineWidth = w;
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.moveTo(x[path[0]], y[path[0]]);
      for (let i = 1; i < path.length; i++) ctx.lineTo(x[path[i]], y[path[i]]);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    ctx.restore();
  }

  // Linhas finas dos mini-painéis até o nó-âncora, na cor do tom do painel.
  for (const a of g.anchors) {
    ctx.strokeStyle = ctx.fillStyle = a.rgb;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(a.px, a.py);
    ctx.lineTo(x[a.node], y[a.node]);
    ctx.stroke();
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(a.px, a.py, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Nós de fundo e do meio.
  for (let l = 0; l < 2; l++) {
    ctx.fillStyle = l === 0 ? MIST : CYAN;
    const r = NODE_RADIUS[l];
    for (let lvl = 0; lvl < FADE_LEVELS; lvl++) {
      const bucket = g.nodeBuckets[l * FADE_LEVELS + lvl];
      if (!bucket.length) continue;
      ctx.globalAlpha = NODE_ALPHA[l] * fadeAlpha(lvl);
      ctx.beginPath();
      for (const i of bucket) {
        ctx.moveTo(x[i] + r, y[i]);
        ctx.arc(x[i], y[i], r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  // Nós do caminho em verde-água.
  if (path.length > 1) {
    ctx.fillStyle = TEAL;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    for (const i of path) {
      if (layer[i] === 2) continue;
      ctx.moveTo(x[i] + 2.5, y[i]);
      ctx.arc(x[i], y[i], 2.5, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  if (s.animate) {
    // Pulsos: ponto de 2px com rastro de 24px que se apaga.
    ctx.strokeStyle = ctx.fillStyle = CYAN;
    for (const p of pulses) {
      const a = edges[p.edge * 2];
      const b = edges[p.edge * 2 + 1];
      const from = p.dir === 1 ? a : b;
      const to = p.dir === 1 ? b : a;
      const len = Math.hypot(x[to] - x[from], y[to] - y[from]) || 1;
      const ux = (x[to] - x[from]) / len;
      const uy = (y[to] - y[from]) / len;
      const hx = x[from] + ux * len * p.t;
      const hy = y[from] + uy * len * p.t;
      const fade = Math.sin(Math.PI * p.t); // entra e sai nas pontas
      const trail = Math.min(24, len * p.t) / 3;
      for (let k = 0; k < 3; k++) {
        ctx.globalAlpha = 0.55 * fade * (0.5 - k * 0.15);
        ctx.beginPath();
        ctx.moveTo(hx - ux * trail * k, hy - uy * trail * k);
        ctx.lineTo(hx - ux * trail * (k + 1), hy - uy * trail * (k + 1));
        ctx.stroke();
      }
      ctx.globalAlpha = 0.55 * fade;
      ctx.beginPath();
      ctx.arc(hx, hy, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Um pulso verde-água percorre o caminho detectado a cada ~6 s.
    if (path.length > 1 && g.pathLength > 0) {
      const travel = g.pathLength / PATH_SPEED;
      const u = (s.time % (travel + PATH_GAP)) * PATH_SPEED;
      ctx.save();
      clipPath();
      if (u <= g.pathLength) {
        let acc = 0;
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1];
          const b = path[i];
          const len = Math.hypot(x[b] - x[a], y[b] - y[a]);
          if (acc + len >= u) {
            const t = len ? (u - acc) / len : 0;
            const hx = x[a] + (x[b] - x[a]) * t;
            const hy = y[a] + (y[b] - y[a]) * t;
            ctx.fillStyle = TEAL;
            ctx.globalAlpha = 0.12;
            ctx.beginPath();
            ctx.arc(hx, hy, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 0.6;
            ctx.beginPath();
            ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
          acc += len;
        }
      }
      ctx.restore();
    }
  }

  // Hubs: halo (preenchimento + anel) que "respira" a cada 6 s, e o núcleo.
  ctx.strokeStyle = ctx.fillStyle = TEAL;
  for (let k = 0; k < g.hubs.length; k++) {
    const h = g.hubs[k];
    const f = 0.35 + 0.65 * g.fade[h];
    if (s.halo) {
      const scale = s.animate ? 1 + 0.175 * (1 - Math.cos((s.time / 6 + k * 0.23) * Math.PI * 2)) : 1;
      ctx.globalAlpha = 0.05 * f;
      ctx.beginPath();
      ctx.arc(x[h], y[h], 12 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.08 * f;
      ctx.beginPath();
      ctx.arc(x[h], y[h], 16 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.6 * f;
    ctx.beginPath();
    ctx.arc(x[h], y[h], 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Avança os pulsos; ao fim da aresta, seguem por uma vizinha (o dado "flui"). */
export function stepPulses(g: SceneGraph, pulses: Pulse[], dt: number, rand: () => number) {
  for (const p of pulses) {
    const a = g.edges[p.edge * 2];
    const b = g.edges[p.edge * 2 + 1];
    const len = Math.hypot(g.bx[b] - g.bx[a], g.by[b] - g.by[a]) || 1;
    p.t += (p.speed * dt) / len;
    if (p.t < 1) continue;
    const arrived = p.dir === 1 ? b : a;
    const options = g.adjacency[arrived];
    let next = -1;
    for (let tries = 0; tries < 4 && options.length; tries++) {
      const e = options[Math.floor(rand() * options.length)];
      if (e !== p.edge && g.canTravel[e]) {
        next = e;
        break;
      }
    }
    if (next < 0) next = g.travel[Math.floor(rand() * g.travel.length)];
    if (next === undefined) continue;
    p.edge = next;
    p.dir = g.edges[next * 2] === arrived ? 1 : -1;
    p.t = 0;
  }
}

export { rng };
