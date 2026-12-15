import {Fraction, one, two, zero} from "./rational";
import {type BeamInput, type BeamLoad} from "./solveBeam";

export const NORMALIZED_BEAM_VERSION="beam-statics-rational-1.0.0";
export type ExactInterval = {x:Fraction; end:Fraction; q:Fraction; m:Fraction; p:Fraction};

export function mapBeam<A,B>(input:BeamInput<A>, coordinate:(v:A)=>B, action:(v:A,kind:BeamLoad["kind"])=>B):BeamInput<B> {
  return {
    length:coordinate(input.length),
    supports:input.supports.map(s=>({...s,x:coordinate(s.x)})),
    hinges:input.hinges.map(coordinate),
    loads:input.loads.map(l=>l.kind==="uniform"
      ? {...l,x:coordinate(l.x),end:coordinate(l.end),value:action(l.value,l.kind)}
      : {...l,x:coordinate(l.x),value:action(l.value,l.kind)})
  };
}

// Exact integration of dQ*/dt = p*, dM*/dt = Q*. See docs/spec.md.
export function exactOrdinate({q,m,p}:ExactInterval,s:Fraction) {
  return {q:q.add(p.mul(s)),m:m.add(s.mul(q.add(p.mul(s).div(two))))};
}

type HingeSide = "left" | "right";

/** Orientation of a virtual couple applied to one member at a released joint. */
export function solveExactBeam(input:BeamInput<Fraction>, hingeCoupleSide?:HingeSide) {
  try {
    return {ok:true as const,solverVersion:NORMALIZED_BEAM_VERSION,input,...solve(input,hingeCoupleSide)};
  } catch(error) {
    return {ok:false as const,solverVersion:NORMALIZED_BEAM_VERSION,
      message:error instanceof Error?error.message:"Ошибка учебного расчёта."};
  }
}

export function solveNormalizedBeam(draft:BeamInput<string>) {
  try {
    return solveExactBeam(mapBeam(draft,Fraction.parse,Fraction.parse));
  } catch(error) {
    return {ok:false as const,solverVersion:NORMALIZED_BEAM_VERSION,
      message:error instanceof Error?error.message:"Ошибка учебного расчёта."};
  }
}

function solve({length,supports,hinges,loads}:BeamInput<Fraction>, hingeCoupleSide?:HingeSide) {
  const valid=(x:Fraction)=>x.cmp(zero)>=0&&x.cmp(length)<=0;
  const unique=(xs:Fraction[])=>new Set(xs.map(String)).size===xs.length;
  if (length.cmp(zero)<=0) throw new Error("Длина балки должна быть положительной.");
  if (supports.some(s=>!valid(s.x))||!unique(supports.map(s=>s.x))) throw new Error("Проверьте координаты опор.");
  if (!unique(hinges)||hinges.some(x=>!valid(x)||x.zero||x.cmp(length)===0||supports.some(s=>s.fixed&&s.x.cmp(x)===0)))
    throw new Error("Внутренние шарниры должны иметь разные координаты внутри балки вне заделок.");
  if (loads.some(l=>!valid(l.x)||(l.kind==="uniform"&&(!valid(l.end)||l.end.cmp(l.x)<=0))||
    (l.kind==="couple"&&!hingeCoupleSide&&hinges.some(x=>x.cmp(l.x)===0)))) throw new Error("Проверьте координаты нагрузок. Пара во внутреннем шарнире недопустима.");

  const unknowns=supports.flatMap(({x,fixed},support)=>fixed
    ? [{x,kind:"force" as const,support},{x,kind:"couple" as const,support}]
    : [{x,kind:"force" as const,support}]);
  if(unknowns.length!==hinges.length+2) throw new Error("Число реакций должно равняться числу внутренних шарниров плюс два.");
  const moment=(l:BeamLoad<Fraction>,at:Fraction,cut:boolean)=>{
    if(cut&&l.x.cmp(at)>=0){
      return l.x.cmp(at)===0&&l.kind==="couple"&&hingeCoupleSide==="left"?l.value:zero;
    }
    if(l.kind==="couple")return l.value;
    const arm=l.x.sub(at);
    if(l.kind!=="uniform")return l.value.mul(arm);
    const h=(cut&&at.cmp(l.end)<0?at:l.end).sub(l.x);
    return l.value.mul(h).mul(arm.add(h.div(two)));
  };
  const rows=(l:BeamLoad<Fraction>)=>[
    l.kind==="uniform"?l.value.mul(l.end.sub(l.x)):l.kind==="force"?l.value:zero,
    moment(l,zero,false),...hinges.map(x=>moment(l,x,true))
  ];
  const columns=unknowns.map(l=>rows({...l,value:one}));
  const applied=loads.map(rows);
  const equations=unknowns.map((_,i)=>({
    coefficients:columns.map(c=>c[i]!),
    constant:applied.reduce((sum,r)=>sum.add(r[i]!),zero)
  }));
  const matrix=equations.map(r=>[...r.coefficients,r.constant.neg()]);
  for(let i=0;i<matrix.length;i++){
    const pivot=matrix.findIndex((row,j)=>j>=i&&!row[i]!.zero);
    if(pivot<0)throw new Error("Схема образует механизм.");
    [matrix[i],matrix[pivot]]=[matrix[pivot]!,matrix[i]!];
    const divisor=matrix[i]![i]!;
    matrix[i]=matrix[i]!.map(v=>v.div(divisor));
    for(let j=0;j<matrix.length;j++){
      if(i===j||matrix[j]![i]!.zero)continue;
      const factor=matrix[j]![i]!;
      matrix[j]=matrix[j]!.map((v,k)=>v.sub(matrix[i]![k]!.mul(factor)));
    }
  }
  const reactions=unknowns.map((r,i)=>({...r,value:matrix[i]!.at(-1)!}));
  const actions=[...loads,...reactions];
  const knots=[...new Map([zero,length,...hinges,...actions.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])]
    .map(x=>[String(x),x])).values()].sort((a,b)=>a.cmp(b));
  let q=zero,m=zero;
  let peak={x:zero,m:zero};
  const extrema:{x:Fraction;m:Fraction}[]=[];
  const intervals=knots.slice(0,-1).map((x,i)=>{
    const end=knots[i+1]!;
    for(const l of actions){
      if(l.x.cmp(x)!==0)continue;
      if(l.kind==="force")q=q.add(l.value);
      if(l.kind==="couple")m=m.sub(l.value);
    }
    const p=loads.reduce((sum,l)=>l.kind==="uniform"&&l.x.cmp(x)<=0&&l.end.cmp(end)>=0?sum.add(l.value):sum,zero);
    const interval={x,end,q,m,p},h=end.sub(x);
    const root=p.zero?zero:q.neg().div(p);
    const internal=root.cmp(zero)>0&&root.cmp(h)<0;
    if(internal)extrema.push({x:x.add(root),m:exactOrdinate(interval,root).m});
    for(const s of [zero,h,...(internal?[root]:[])]){
      const value=exactOrdinate(interval,s).m;
      if(value.abs().cmp(peak.m.abs())>0)peak={x:x.add(s),m:value};
    }
    ({q,m}=exactOrdinate(interval,h));
    return interval;
  });
  return {reactions,intervals,peak,extrema,equations};
}

export type NormalizedSuccess=Extract<ReturnType<typeof solveNormalizedBeam>,{ok:true}>;

export const studyBeam:BeamInput<string>={
  length:"4",supports:[{x:"0",fixed:false},{x:"4",fixed:false}],hinges:[],
  loads:[{kind:"uniform",x:"0",end:"3",value:"-1"},{kind:"force",x:"3",value:"2"},{kind:"couple",x:"1",value:"-1"}]
};
