import { multiplyMatrixVector, solveSmallDense } from "../solver/matrix";

export const BEAM_SOLVER_VERSION = "beam-statics-1.0.0";

export type BeamLoad<T=number> =
  | { kind: "force" | "couple"; x: T; value: T }
  | { kind: "uniform"; x: T; end: T; value: T };

export interface BeamInput<T=number> {
  length: T;
  supports: { x: T; fixed: boolean }[];
  hinges: T[];
  loads: BeamLoad<T>[];
}

export interface BeamInterval {
  x: number;
  end: number;
  q: number;
  m: number;
  p: number;
}

// Integrals of dQ/dx = p and dM/dx = Q, see docs/spec.md (Балки).
export function beamOrdinate({q,m,p}: BeamInterval, s: number) {
  return {q: q+p*s, m: m+s*(q+p*s/2)};
}

export function solveBeam(input: BeamInput) {
  try {
    return {ok: true as const, solverVersion: BEAM_SOLVER_VERSION, ...equilibrium(input)};
  } catch (error) {
    return {ok: false as const, solverVersion: BEAM_SOLVER_VERSION,
      message: error instanceof Error ? error.message : "Ошибка расчёта."};
  }
}

function equilibrium({length, supports, hinges, loads}: BeamInput) {
  const validX = (x: number) => Number.isFinite(x) && x >= 0 && x <= length;
  if (!Number.isFinite(length) || length <= 0) throw new Error("Длина балки должна быть больше нуля.");
  if (supports.some(s=>!validX(s.x)) || new Set(supports.map(s=>s.x)).size !== supports.length)
    throw new Error("Укажите разные координаты опор в пределах балки.");
  if (hinges.some(x=>!validX(x)||x===0||x===length||supports.some(s=>s.fixed&&s.x===x)) || new Set(hinges).size !== hinges.length)
    throw new Error("Внутренние шарниры должны иметь разные координаты внутри балки вне заделок.");
  if (loads.some(l=>!validX(l.x)||!Number.isFinite(l.value)||
    (l.kind==="uniform"&&(!validX(l.end)||l.end<=l.x)) || (l.kind==="couple"&&hinges.includes(l.x))))
    throw new Error("Проверьте координаты и величины нагрузок. Пару во внутреннем шарнире задать нельзя.");

  const unknowns = supports.flatMap(({x,fixed})=>fixed
    ? [{x,kind:"force" as const},{x,kind:"couple" as const}]
    : [{x,kind:"force" as const}]);
  if (unknowns.length !== hinges.length+2)
    throw new Error("Для статически определимой схемы число реакций должно равняться числу внутренних шарниров плюс два.");
  // Global force and moment balance plus moment balance of the part left of each hinge.
  // Divide moment rows by L; distributed loads contribute through their clipped resultant.
  const moment = (l: BeamLoad, at: number, cut: boolean) => {
    if (cut && l.x >= at) return 0;
    if (l.kind==="couple") return l.value/length;
    if (l.kind==="uniform") {
      const h = (cut ? Math.min(at,l.end) : l.end)-l.x;
      return (l.value*h)*((l.x-at+h/2)/length);
    }
    return l.value*((l.x-at)/length);
  };
  const rows = (l: BeamLoad) => [
    l.kind==="uniform" ? l.value*(l.end-l.x) : l.kind==="force" ? l.value : 0,
    moment(l,0,false), ...hinges.map(x=>moment(l,x,true))
  ];
  const columns = unknowns.map(l=>rows({...l,value:l.kind==="couple"?length:1}));
  const matrix = columns.map((_,i)=>columns.map(c=>c[i]!));
  const appliedRows = loads.map(rows);
  const rhs = columns.map((_,i)=>-appliedRows.reduce((sum,r)=>sum+r[i]!,0));
  let values: number[];
  try { values = solveSmallDense(matrix,rhs); }
  catch { throw new Error("Схема образует механизм или реакции численно не определяются."); }
  const residual = multiplyMatrixVector(matrix,values).map((v,i)=>v-rhs[i]!);
  if (residual.some((r,i)=>!Number.isFinite(r)||Math.abs(r)>1e-9*Math.max(1,Math.abs(rhs[i]!))))
    throw new Error("Не пройдена проверка равновесия.");

  const reactions = unknowns.map((l,i)=>({...l,value:values[i]!*(l.kind==="couple"?length:1)}));
  if (reactions.some(r=>!Number.isFinite(r.value))) throw new Error("Переполнение при расчёте реакций.");
  const actions = [...loads,...reactions];
  const knots = [...new Set([0,length,...hinges,...actions.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])])].sort((a,b)=>a-b);
  let q=0, m=0;
  let peak={x:0,m:0};
  const intervals = knots.slice(0,-1).map((x,i)=>{
    const end=knots[i+1]!;
    for (const l of actions) {
      if (l.x!==x) continue;
      if (l.kind==="force") q+=l.value;
      if (l.kind==="couple") m-=l.value;
    }
    const p=loads.reduce((sum,l)=>l.kind==="uniform"&&l.x<=x&&l.end>=end?sum+l.value:sum,0);
    const interval={x,end,q,m,p};
    const h=end-x;
    const root=-q/p;
    for (const s of [0,h,...(root>0&&root<h?[root]:[])]) {
      const point=beamOrdinate(interval,s);
      if (![point.q,point.m].every(Number.isFinite)) throw new Error("Переполнение при расчёте эпюр.");
      if (Math.abs(point.m)>Math.abs(peak.m)) peak={x:x+s,m:point.m};
    }
    ({q,m}=beamOrdinate(interval,h));
    return interval;
  });
  return {reactions, intervals, peak, residual};
}
