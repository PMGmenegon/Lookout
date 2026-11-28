type Kind = 'hub' | 'mid' | 'edge';

// Grafo fixo (viewBox 480×360): 3 hubs (casos), 5 nós secundários, 10 periféricos.
const NODES: Array<{ x: number; y: number; k: Kind }> = [
  { x: 250, y: 170, k: 'hub' }, // 0 — caso central
  { x: 360, y: 110, k: 'hub' }, // 1
  { x: 330, y: 260, k: 'hub' }, // 2
  { x: 160, y: 120, k: 'mid' }, // 3
  { x: 170, y: 245, k: 'mid' }, // 4
  { x: 440, y: 200, k: 'mid' }, // 5
  { x: 270, y: 60, k: 'mid' }, // 6
  { x: 420, y: 310, k: 'mid' }, // 7
  { x: 60, y: 80, k: 'edge' }, // 8
  { x: 70, y: 190, k: 'edge' }, // 9
  { x: 90, y: 300, k: 'edge' }, // 10
  { x: 200, y: 330, k: 'edge' }, // 11
  { x: 150, y: 30, k: 'edge' }, // 12
  { x: 380, y: 30, k: 'edge' }, // 13
  { x: 465, y: 90, k: 'edge' }, // 14
  { x: 255, y: 310, k: 'edge' }, // 15
  { x: 465, y: 345, k: 'edge' }, // 16
  { x: 30, y: 240, k: 'edge' }, // 17
];

const EDGES: Array<[number, number]> = [
  [0, 3], [0, 4], [0, 6], [0, 15], [3, 8], [3, 12], [3, 9], [4, 9], [4, 10], [4, 11],
  [4, 17], [6, 12], [6, 13], [1, 13], [1, 14], [1, 5], [1, 6], [2, 7], [2, 11], [2, 15],
  [5, 14], [5, 7], [7, 16], [9, 17], [8, 12], [10, 11],
];

// Vínculo detectado entre casos: 4 arestas destacadas.
const LINK_PATH = 'M160 120 L250 170 L360 110 L440 200 L330 260';

// Raios em unidades do viewBox. Ampliado em tela cheia (slice), o SVG escala ~2–3×;
// os traços usam non-scaling-stroke para continuarem finos.
const RADIUS: Record<Kind, number> = { hub: 2.5, mid: 1.6, edge: 1.1 };

/**
 * Grafo de conexões decorativo, ampliado para cobrir a área inteira (como
 * background-size: cover). Opacidades e animações ficam no CSS (.network__*),
 * para variarem por largura de tela e respeitarem prefers-reduced-motion.
 */
export function NetworkGraphic({ className }: { className?: string }) {
  return (
    <svg
      className={['network', className ?? ''].filter(Boolean).join(' ')}
      viewBox="0 0 480 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="network__edges" stroke="var(--lk-mist)" strokeWidth="1">
        {EDGES.map(([a, b]) => (
          <line
            key={`${a}-${b}`}
            x1={NODES[a].x}
            y1={NODES[a].y}
            x2={NODES[b].x}
            y2={NODES[b].y}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>

      <path
        className="network__link"
        d={LINK_PATH}
        fill="none"
        stroke="var(--lk-teal-500)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />

      {NODES.map((n, i) => {
        if (n.k === 'hub') {
          return (
            <g key={i}>
              <circle
                className="network__halo"
                style={{ animationDelay: `${(i % 3) * 1.3}s` }}
                cx={n.x}
                cy={n.y}
                r={RADIUS.hub * 2.4}
                fill="var(--lk-teal-500)"
              />
              <circle className="network__node network__node--hub" cx={n.x} cy={n.y} r={RADIUS.hub} fill="var(--lk-teal-500)" />
            </g>
          );
        }
        if (n.k === 'mid') {
          return <circle key={i} className="network__node network__node--mid" cx={n.x} cy={n.y} r={RADIUS.mid} fill="var(--lk-cyan-500)" />;
        }
        return <circle key={i} className="network__node network__node--edge" cx={n.x} cy={n.y} r={RADIUS.edge} fill="var(--lk-mist)" />;
      })}
    </svg>
  );
}
