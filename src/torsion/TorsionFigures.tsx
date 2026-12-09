import type { Shaft, TorsionResult } from "./solve";
import { reportNumber as n } from "./reportNumbers";

const width = 760;
const left = 58;
const right = 702;
type Segment = TorsionResult["segments"][number];

function signed(value: number) {
  return (value > 0 ? "+" : "") + n(value);
}

function placeLabels(entries: { x: number; text: string }[]) {
  const ends: number[] = [];
  return entries.map(entry => {
    const halfWidth = entry.text.length * 4.1 + 4;
    const x = Math.max(halfWidth, Math.min(width - halfWidth, entry.x));
    let lane = ends.findIndex(end => end <= x - halfWidth);
    if (lane < 0) lane = ends.length;
    ends[lane] = x + halfWidth;
    return { ...entry, x, lane };
  });
}

function laneCount(labels: ReturnType<typeof placeLabels>) {
  return Math.max(0, ...labels.map(label => label.lane + 1));
}

function ShaftScheme({ shaft, result, nodes, momentNames }: {
  shaft: Shaft; result: TorsionResult; nodes: number[]; momentNames: string[];
}) {
  const loads = result.loads.flatMap((moment, i) => {
    const reaction = shaft.fixed ? (i === 0 ? result.left : i === nodes.length - 1 ? result.right : 0) : 0;
    return [
      ...(moment || (!shaft.fixed && i === shaft.unknown)
        ? [{ x: nodes[i]!, text: momentNames[i] + " = " + signed(moment / 1000), moment }] : []),
      ...(shaft.fixed && (i === 0 || i === nodes.length - 1)
        ? [{ x: nodes[i]!, text: (i === 0 ? "M_A" : "M_B") + " = " + signed(reaction / 1000), moment: reaction }] : []),
    ];
  });
  const loadLabels = placeLabels(loads);
  const middles = nodes.slice(0, -1).map((x, i) => (x + nodes[i + 1]!) / 2);
  const sizes = placeLabels(result.segments.map((v, i) => ({ x: middles[i]!, text: "⌀ " + n(v.d) })));
  const lengths = placeLabels(shaft.lengths.map((v, i) => ({ x: middles[i]!, text: n(v) })));
  const sizeLanes = laneCount(sizes), loadLanes = laneCount(loadLabels);
  const axis = 47 + 15 * Math.max(loadLanes, 1);
  const dim = axis + 47 + 15 * (sizeLanes - 1);
  const height = dim + 13 + 15 * laneCount(lengths);
  const maxD = Math.max(...result.segments.map(v => v.d));
  return <figure>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Расчётная схема вала">
      <text x="0" y="13" className="torsion-svg-title">Расчётная схема · моменты, кН·м · размеры, м · итоговые диаметры</text>
      {nodes.map((x, i) => <line key={i} className="torsion-boundary" x1={x} x2={x} y1={axis + 13} y2={height - 5}
        stroke="#a2a9ae" strokeDasharray="3 3"/>)}
      {result.segments.map((v, i) => {
        const h = 11 * v.d / maxD;
        return <rect key={i} x={nodes[i]} y={axis - h} width={nodes[i + 1]! - nodes[i]!} height={2 * h}
          fill="#e1e8ec" stroke="#1b2b35"/>;
      })}
      <line x1={left} x2={right} y1={axis} y2={axis} stroke="#64727b" strokeDasharray="8 3 2 3"/>
      {shaft.fixed ? [left, right].map((x, i) => <g key={i} transform={`translate(${x} ${axis}) scale(${i ? -1 : 1} 1)`} stroke="#1b2b35">
        <path d="M0 -16V16 M0 -15l-9 7 M0 -7l-9 7 M0 1l-9 7 M0 9l-9 7" fill="none"/>
      </g>) : shaft.bearings.map(i => <g key={i} transform={`translate(${nodes[i]} ${axis})`} stroke="#1b2b35" fill="#9baab3">
        <path d="M-9 -17h18v5H-9z M-9 12h18v5H-9z"/>
      </g>)}
      {loadLabels.map((label, i) => {
        const x = loads[i]!.x, y = 33 + label.lane * 15, value = loads[i]!.moment;
        const arrow = i > 0 && loads[i - 1]!.x === x ? 13 : 0;
        return <g key={i}>
          <path d={`M${label.x} ${y + 3} L${x + arrow} ${axis - 17}`} stroke="#93a0a8" fill="none"/>
          {value !== 0 && <path transform={`translate(${x + arrow} ${axis}) scale(1 ${value < 0 ? -1 : 1})`}
            d="M2 14C-15 14 -15 -14 2 -14m-5 -3 5 3 -5 3" stroke="#1b2b35" fill="none"/>}
          <text x={label.x} y={y}>{label.text}</text>
        </g>;
      })}
      {sizes.map((label, i) => <g key={i}>
        <path d={`M${middles[i]} ${axis + 11}L${label.x} ${axis + 23 + label.lane * 15}`} stroke="#93a0a8"/>
        <text x={label.x} y={axis + 34 + label.lane * 15}>{label.text}</text>
      </g>)}
      <path d={`M${left} ${dim}H${right} ` + nodes.map(x => `M${x - 3} ${dim + 3}l6 -6`).join(" ")} stroke="#1b2b35"/>
      {lengths.map((label, i) => <g key={i}>
        {label.lane > 0 && <line x1={middles[i]} x2={label.x} y1={dim} y2={dim + 5 + label.lane * 15} stroke="#93a0a8"/>}
        <text x={label.x} y={dim + 14 + label.lane * 15}>{label.text}</text>
      </g>)}
    </svg>
  </figure>;
}

function spiralHatching(start: number, end: number, axis: number, ordinate: number) {
  const span = end - start;
  const turns = Math.max(1, Math.round(span / 22));
  const radius = span / turns / 3;
  const steps = turns * 20;
  // An ellipse whose centre advances along the shaft on each turn.
  return Array.from({ length: steps + 1 }, (_, step) => {
    const t = step / steps, angle = 2 * Math.PI * turns * t;
    const x = start + radius + (span - 2 * radius) * t + radius * Math.sin(angle);
    const y = axis + (ordinate - axis) * (0.5 - 0.44 * Math.cos(angle));
    return `${step === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
}

function Epure({ title, nodes, pairs, continuous, unitScale, spiral }: {
  title: string; nodes: number[]; pairs: [number, number][]; continuous: boolean; unitScale: number; spiral: boolean;
}) {
  const max = Math.max(...pairs.flatMap(pair => pair.map(Math.abs)));
  const ordinates = continuous
    ? [pairs[0]![0], ...pairs.map(pair => pair[1])]
    : pairs.map(pair => pair[0]);
  const entries = ordinates.map((value, i) => ({
    x: continuous ? nodes[i]! : (nodes[i]! + nodes[i + 1]!) / 2,
    value, text: signed(value / unitScale),
  }));
  const positive = entries.filter(entry => entry.value >= 0);
  const negative = entries.filter(entry => entry.value < 0);
  const upper = placeLabels(positive), lower = placeLabels(negative);
  const axis = 57 + 14 * Math.max(1, laneCount(upper));
  const height = axis + 39 + 14 * Math.max(1, laneCount(lower));
  const y = (value: number) => axis - (max ? value / max * 25 : 0);
  const points = pairs.map(([a, b], i) => `${nodes[i]},${y(a)} ${nodes[i + 1]},${y(b)}`).join(" ");
  const [beforeTau, afterTau] = title.split("τ");
  function labels(placed: typeof upper, all: typeof entries, above: boolean) {
    return placed.map((label, i) => {
      const entry = all[i]!;
      const baseline = above ? axis - 34 - 14 * label.lane : axis + 42 + 14 * label.lane;
      return <g key={i}>
        <line x1={entry.x} x2={label.x} y1={y(entry.value)} y2={baseline + (above ? 3 : -10)} stroke="#99a4ab"/>
        {continuous && <circle cx={entry.x} cy={y(entry.value)} r="2" fill="#1b2b35"/>}
        <text x={label.x} y={baseline}>{label.text}</text>
      </g>;
    });
  }
  return <figure>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
      <text x="0" y="13" className="torsion-svg-title">
        {beforeTau}{afterTau !== undefined && <><tspan fontFamily="Georgia, serif" fontStyle="italic" fontSize="18">τ</tspan>{afterTau}</>}
      </text>
      {nodes.map((x, i) => <line key={i} className="torsion-boundary" x1={x} x2={x} y1="22" y2={height - 5} stroke="#b5bdc2" strokeDasharray="3 3"/>)}
      {pairs.map(([a, b], i) => {
        const start = nodes[i]!, end = nodes[i + 1]!, span = end - start;
        const count = Math.max(1, Math.ceil(span / 9));
        const crossing = a < 0 && b > 0 || a > 0 && b < 0;
        const zero = crossing ? Math.abs(a) / (Math.abs(a) + Math.abs(b)) : 0;
        const regions = crossing ? [[0, zero], [zero, 1]] as const : [[0, 1]] as const;
        return <g key={i}>
          {spiral ? a !== 0 && <path className="torsion-spiral" d={spiralHatching(start, end, axis, y(a))}
            fill="none" stroke="#8495a0" strokeLinejoin="round"/> : Array.from({ length: count }, (_, j) => {
            const t = (j + 0.5) / count, x = start + t * span;
            return <line key={j} x1={x} x2={x} y1={axis} y2={y(a * (1 - t) + b * t)} stroke="#8495a0"/>;
          })}
          {regions.map(([from, to]) => {
            const t = (from + to) / 2;
            const value = a * (1 - t) + b * t;
            const x = start + t * span;
            const shift = (y(value) - axis) / 2;
            return (to - from) * span > 28 && Math.abs(shift) >= 8 && <g key={from}>
              <circle cx={x} cy={axis + shift} r="7" fill="white" stroke="#8495a0"/>
              <text x={x} y={axis + shift + 4} fontSize="12">{value > 0 ? "+" : "−"}</text>
            </g>;
          })}
        </g>;
      })}
      <path d={`M${left - 10} ${axis}H${right + 10}`} stroke="#52636f"/>
      <text x={left - 17} y={axis + 4}>0</text>
      <polyline points={points} fill="none" stroke="#1b2b35" strokeWidth="1.6"/>
      {labels(upper, positive, true)}
      {labels(lower, negative, false)}
    </svg>
  </figure>;
}

export function TorsionFigures({ shaft, result, momentNames }: { shaft: Shaft; result: TorsionResult; momentNames: string[] }) {
  const total = result.segments.at(-1)!.end;
  const nodes = [left, ...result.segments.map(v => left + (right - left) * (v.end / total))];
  const plots: [title: string, field: "torque" | "stress" | "phi" | "rate", scale: number, segments: Segment[]][] = [
    ["Крутящий момент Mк, кН·м", "torque", 1e3, result.segments],
    ["Касательные напряжения τ по прочности, МПа", "stress", 1e6, result.initial],
    ["Накопленный угол φ по прочности, ×10⁻⁴ рад", "phi", 1e-4, result.initial],
    ["Относительный угол θ по прочности, ×10⁻⁴ м⁻¹", "rate", 1e-4, result.initial],
    ["Относительный угол θ после проверки жёсткости, м⁻¹", "rate", 1, result.segments],
    ["Накопленный угол φ после проверки жёсткости, рад", "phi", 1, result.segments],
    ["Касательные напряжения τ после проверки жёсткости, МПа", "stress", 1e6, result.segments],
  ];
  return <section className="torsion-figures" aria-label="Расчётная схема и семь эпюр">
    <ShaftScheme shaft={shaft} result={result} nodes={nodes} momentNames={momentNames}/>
    {plots.map(([title, field, scale, segments]) =>
      <Epure key={title} title={title} nodes={nodes} unitScale={scale} continuous={field === "phi"} spiral={field === "torque"}
        pairs={segments.map((v, i) => [
          field === "phi" ? v.angle : v[field],
          field === "phi" && shaft.fixed && i === segments.length - 1 ? 0 : v[field],
        ])}/>)}
  </section>;
}
