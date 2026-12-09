import {beamOrdinate,type BeamInterval} from "./solveBeam";
import {Fraction,zero,two} from "./rational";
import {exactOrdinate,type ExactInterval,type NormalizedSuccess} from "./solveNormalizedBeam";

export function interiorZeros(i:BeamInterval,field:"q"|"m") {
  const h=i.end-i.x;
  const a=field==="m"?i.p*h*h/2:0,b=(field==="m"?i.q:i.p)*h,c=i[field];
  const scale=Math.max(Math.abs(a),Math.abs(b),Math.abs(c));
  if(!scale)return [];
  const [A,B,C]=[a/scale,b/scale,c/scale] as const;
  const discriminant=B*B-4*A*C;
  const r=discriminant>=0?-(B+(B<0?-1:1)*Math.sqrt(discriminant))/2:NaN;
  const roots=A===0?(B===0?[]:[-C/B]):r===0?[-B/(2*A)]:[r/A,C/r];
  return [...new Set(roots.filter(v=>v>0&&v<1).map(v=>v*h))].sort((a,b)=>a-b);
}

function perfectRoot(value:bigint) {
  if(value<0n)return undefined;
  if(value<2n)return value;
  let x=1n<<BigInt(Math.ceil(value.toString(2).length/2));
  for(;;){
    const next=(x+value/x)/2n;
    if(next>=x)return x*x===value?x:undefined;
    x=next;
  }
}

function exactMomentZeros(i:ExactInterval) {
  const {x,end,q,m,p}=i;
  const h=end.sub(x);
  if(p.zero)return q.zero?[]:[m.neg().div(q)].filter(s=>s.cmp(zero)>0&&s.cmp(h)<0);
  const d=q.mul(q).sub(two.mul(p).mul(m));
  if(d.cmp(zero)<0)return [];
  const num=perfectRoot(d.numerator),den=perfectRoot(d.denominator);
  if(num===undefined||den===undefined)return undefined;
  const root=new Fraction(num,den);
  return (root.zero?[q.neg().div(p)]:[q.neg().add(root).div(p),q.neg().sub(root).div(p)])
    .filter(s=>s.cmp(zero)>0&&s.cmp(h)<0);
}

type Position={x:number;exact?:Fraction};
export function beamFeatures(intervals:BeamInterval[],peak:{x:number;m:number},exact?:NormalizedSuccess) {
  const zeros:Position[]=[], extrema:Position[]=[], ranges:{start:Position;end:Position}[]=[];
  const peaks:Position[]=[],zeroRanges:typeof ranges=[];
  const momentScale=Math.abs(peak.m);
  const close=(a:number,b:number)=>Math.abs(a-b)<=1e-11*Math.max(momentScale,Math.abs(a),Math.abs(b));
  const add=(list:Position[],point:Position)=>{
    if(!list.some(p=>Math.abs(p.x-point.x)<=8*Number.EPSILON*Math.max(Math.abs(p.x),Math.abs(point.x))))list.push(point);
  };
  intervals.forEach((v,j)=>{
    const e=exact?.intervals[j],h=v.end-v.x;
    const start=e?{x:v.x,exact:e.x}:{x:v.x};
    const end=e?{x:v.end,exact:e.end}:{x:v.end};
    const endM=beamOrdinate(v,h).m;
    const whole=e?e.q.zero&&e.p.zero:v.q===0&&v.p===0;
    const zeroMoment=whole&&(e?e.m.zero:v.m===0);
    if(zeroMoment)zeroRanges.push({start,end});
    for(const [point,value,exactValue] of [[start,v.m,e?.m],[end,endM,e?exactOrdinate(e,e.end.sub(e.x)).m:undefined]] as const){
      if(exactValue?exactValue.zero:close(value,0))add(zeros,point);
      if(exactValue?exactValue.abs().cmp(exact!.peak.m.abs())===0:close(Math.abs(value),momentScale))add(peaks,point);
    }
    const rational=e?exactMomentZeros(e):undefined;
    if(rational)rational.forEach(s=>add(zeros,{x:e!.x.add(s).number(),exact:e!.x.add(s)}));
    else interiorZeros(v,"m").forEach(s=>add(zeros,{x:v.x+s}));
    const stationary=-v.q/v.p;
    if(stationary>0&&stationary<h){
      const x=e?.x.sub(e.q.div(e.p)), point=x?{x:x.number(),exact:x}:{x:v.x+stationary};
      add(extrema,point);
      if(e?exactOrdinate(e,x!.sub(e.x)).m.abs().cmp(exact!.peak.m.abs())===0:close(Math.abs(beamOrdinate(v,stationary).m),momentScale))add(peaks,point);
    }
    if(momentScale>0&&whole&&(e?e.m.abs().cmp(exact!.peak.m.abs())===0:close(Math.abs(v.m),momentScale)))ranges.push({start,end});
  });
  const boundaryZeros=zeros.filter(p=>p.x===intervals[0]?.x||p.x===intervals.at(-1)?.end);
  return {zeroRanges,boundaryZeros,zeros:zeros.sort((a,b)=>a.x-b.x),extrema,ranges,peaks:momentScale===0?[]:peaks.filter(p=>!ranges.some(({start,end})=>p.x>=start.x&&p.x<=end.x))};
}
export type BeamFeatures=ReturnType<typeof beamFeatures>;
export type BeamPosition=Position;
