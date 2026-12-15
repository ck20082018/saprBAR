import {interiorZeros} from "./beamFeatures";
import {Fraction,one,two,zero} from "./rational";
import type {BeamInput,BeamLoad} from "./solveBeam";
import {exactOrdinate,solveExactBeam,type ExactInterval,type NormalizedSuccess} from "./solveNormalizedBeam";

export type MotionKind = "vertical" | "rotation";
export type WorkMethod = "division" | "layers" | "both";
export type StiffnessZone = {end:string; elasticModulus:number; inertia:number};
export interface MotionOptions {
  x:string; kind:MotionKind; direction:1|-1; side:"left"|"right"; method:WorkMethod;
  elasticModulus:number; inertia:number; zones:StiffnessZone[];
}
type Scale = {q:number;ell:number};
type Polynomial = readonly [Fraction,Fraction,Fraction];
type Action = {load:BeamLoad<Fraction>;name:string};
type Zone = {end:Fraction;ei:Fraction};
const integer=(n:number)=>new Fraction(BigInt(n));
const power=(v:Fraction,n:number)=>new Fraction(v.numerator**BigInt(n),v.denominator**BigInt(n));
const sum=(values:Fraction[])=>values.reduce((a,b)=>a.add(b),zero);
const fromNumber=(v:number)=>Fraction.parse(String(v));
const sorted=(xs:Fraction[])=>[...new Map(xs.map(v=>[String(v),v])).values()].sort((a,b)=>a.cmp(b));

function poly(i:ExactInterval, x:Fraction):Polynomial {
  const values=exactOrdinate(i,x.sub(i.x));
  return [values.m,values.q,i.p.div(two)];
}
function at([a,b,c]:Polynomial,s:Fraction) {
  return a.add(s.mul(b.add(s.mul(c))));
}
function polynomialMoment(coefficients: readonly Fraction[], length:Fraction, order:number) {
  return sum(coefficients.map((c,j)=>c.mul(power(length,j+order+1)).div(integer(j+order+1))));
}

/** Separate calculation by the polynomial product in Mohr's integral. */
function mohr(real:Polynomial, unit:Polynomial, length:Fraction) {
  return sum(real.flatMap((a,i)=>unit.map((b,j)=>a.mul(b).mul(power(length,i+j+1)).div(integer(i+j+1)))));
}

function actionPolynomial({load}:Action,start:Fraction):Polynomial {
  const s=start.sub(load.x);
  if(s.cmp(zero)<0)return [zero,zero,zero];
  const v=load.value;
  if(load.kind==="force")return [v.mul(s),v,zero];
  if(load.kind==="couple")return [v.neg(),zero,zero];
  if(load.kind==="uniform"){
    if(start.cmp(load.end)<0)return [v.mul(power(s,2)).div(two),v.mul(s),v.div(two)];
    const h=load.end.sub(load.x),r=v.mul(h);
    return [r.mul(s.sub(h.div(two))),r,zero];
  }
  return [zero,zero,zero];
}

function squareRoot(n:bigint) {
  if(n<0n)return undefined;
  if(n<2n)return n;
  let a=1n<<BigInt(Math.ceil(n.toString(2).length/2));
  for(;;){
    const b=(a+n/a)/2n;
    if(b>=a)return a*a===n?a:undefined;
    a=b;
  }
}
function roots([a,b,c]:Polynomial,length:Fraction) {
  let values:Fraction[], approximate=false;
  if(c.zero)values=b.zero?[]:[a.neg().div(b)];
  else {
    const d=b.mul(b).sub(integer(4).mul(a).mul(c));
    if(d.cmp(zero)<0)return {values:[],approximate};
    const n=squareRoot(d.numerator),k=squareRoot(d.denominator);
    if(n===undefined||k===undefined){
      values=interiorZeros({x:0,end:length.number(),m:a.number(),q:b.number(),p:c.mul(two).number()},"m").map(fromNumber);
      approximate=true;
    }else{
      const r=new Fraction(n,k);
      values=[b.neg().add(r),b.neg().sub(r)].map(v=>v.div(c.mul(two)));
    }
  }
  return {values:sorted(values.filter(v=>v.cmp(zero)>0&&v.cmp(length)<0)),approximate};
}

function figure(id:string,start:Fraction,end:Fraction,real:Polynomial,unit:Polynomial,ei:Fraction,approximate=false) {
  const length=end.sub(start), area=polynomialMoment(real,length,0);
  const first=polynomialMoment(real,length,1);
  const local=area.zero?null:first.div(area);
  const center=local===null?null:start.add(local);
  const ordinate=local===null?null:at(unit,local);
  const work=ordinate===null?unit[1].mul(first):area.mul(ordinate);
  const heights=[real[0],at(real,length)] as const;
  const type=!real[2].zero?"Параболический сегмент":real[1].zero?"Прямоугольник":
    heights.some(h=>h.zero)?"Треугольник":"Трапеция";
  return {id,start,end,real,unit,heights,length,area,first,center,ordinate,work,ei,approximate,type};
}
export type WorkFigure=ReturnType<typeof figure>;

function zonesFor(input:BeamInput<Fraction>,options:MotionOptions):Zone[] {
  const rows=options.zones.length?options.zones:[{end:String(input.length),elasticModulus:options.elasticModulus,inertia:options.inertia}];
  let previous=zero;
  const zones=rows.map(row=>{
    const end=Fraction.parse(row.end);
    if(end.cmp(previous)<=0||![row.elasticModulus,row.inertia,row.elasticModulus*row.inertia].every(v=>Number.isFinite(v)&&v>0))
      throw new Error("Границы участков EI должны возрастать. E и Iₓ должны быть положительными.");
    previous=end;
    return {end,ei:fromNumber(row.elasticModulus).mul(fromNumber(row.inertia))};
  });
  if(previous.cmp(input.length)!==0)throw new Error("Последняя граница EI должна совпадать с концом балки.");
  return zones;
}

/** Bending only. Input is SI, or coefficients in t = x/ℓ, qℓ and qℓ² with an explicit scale. */
export function solveVirtualWork(real:NormalizedSuccess,options:MotionOptions,scale?:Scale) {
  const x=Fraction.parse(options.x), input=real.input;
  if(x.cmp(zero)<0||x.cmp(input.length)>0)throw new Error("Координата исследуемого сечения должна лежать на балке.");
  if(scale&&![scale.q,scale.ell].every(v=>Number.isFinite(v)&&v>0))throw new Error("Для численной подстановки задайте положительные q и ℓ.");
  const multiplier=scale?fromNumber(scale.q).mul(power(fromNumber(scale.ell),options.kind==="vertical"?4:3)):one;
  const support=input.supports.find(s=>s.x.cmp(x)===0);
  const restrained=options.kind==="vertical"?!!support:!!support?.fixed;
  const hinge=input.hinges.some(h=>h.cmp(x)===0);
  const unitLoad={kind:options.kind==="vertical"?"force":"couple",x,value:integer(options.direction)} as const;
  const unit=solveExactBeam({...input,loads:[unitLoad]},hinge&&options.kind==="rotation"?options.side:undefined);
  if(!unit.ok)throw new Error(unit.message);
  const zones=zonesFor(input,options);
  const actions:Action[]=[
    ...input.loads.map((load,i)=>({load,name:`${load.kind==="force"?"Сила":load.kind==="couple"?"Пара":"Распределённая нагрузка"} № ${i+1}`})),
    ...real.reactions.map(load=>({load,name:`${load.kind==="force"?"Реакция":"Момент заделки"} опоры № ${load.support+1}`})),
  ];
  const knots=sorted([...real.intervals.map(i=>i.x),...unit.intervals.map(i=>i.x),...zones.map(z=>z.end)]);
  const division:WorkFigure[]=[];
  const layers=actions.map((action,i)=>({name:action.name,id:i+1,figures:[] as WorkFigure[]}));
  let realIndex=0,unitIndex=0,zoneIndex=0;
  let direct=zero,totalWork=zero;
  for(let i=0;i<knots.length-1;i++){
    const start=knots[i]!,end=knots[i+1]!,length=end.sub(start);
    while(real.intervals[realIndex]!.end.cmp(start)<=0)realIndex++;
    while(unit.intervals[unitIndex]!.end.cmp(start)<=0)unitIndex++;
    while(zones[zoneIndex]!.end.cmp(start)<=0)zoneIndex++;
    const ei=zones[zoneIndex]!.ei, realPoly=poly(real.intervals[realIndex]!,start),unitPoly=poly(unit.intervals[unitIndex]!,start);
    if(!unitPoly[2].zero)throw new Error("Единичная эпюра должна быть линейной на каждом расчётном участке.");
    const integral=mohr(realPoly,unitPoly,length);
    totalWork=totalWork.add(integral);
    direct=direct.add(integral.div(ei));
    if(options.method!=="layers"&&!realPoly.every(c=>c.zero)){
      const cuts=roots(realPoly,length), points=[start,...cuts.values.map(s=>start.add(s)),end];
      let work=zero;
      points.slice(0,-1).forEach((a,j)=>{
        const v=figure(`ω${division.length+1}`,a,points[j+1]!,poly(real.intervals[realIndex]!,a),poly(unit.intervals[unitIndex]!,a),ei,cuts.approximate);
        work=work.add(v.work);division.push(v);
      });
      if(work.cmp(integral)!==0)throw new Error(`Разбиение расходится с интегралом Мора на участке ${start}…${end}.`);
    }
    if(options.method!=="division"){
      const coefficients=actions.map(a=>actionPolynomial(a,start));
      if(realPoly.some((v,j)=>v.cmp(sum(coefficients.map(row=>row[j]!)))!==0))
        throw new Error(`Сумма слоёв не совпала с грузовой эпюрой на участке ${start}…${end}.`);
      let work=zero;
      coefficients.forEach((v,j)=>{
        if(v.every(c=>c.zero))return;
        const layer=layers[j]!;
        const part=figure(`ω${layer.id}.${layer.figures.length+1}`,start,end,v,unitPoly,ei);
        layer.figures.push(part);work=work.add(part.work);
      });
      if(work.cmp(integral)!==0)throw new Error(`Расслоение расходится с интегралом Мора на участке ${start}…${end}.`);
    }
  }
  const combination=(rows:WorkFigure[])=>sum(rows.map(r=>r.work.div(r.ei))).mul(multiplier);
  const displacement=direct.mul(multiplier).number();
  if(!Number.isFinite(displacement))throw new Error("Перемещение выходит за численный диапазон.");
  const constant=zones.every(z=>z.ei.cmp(zones[0]!.ei)===0);
  return {unit,real,x,hinge,restrained,division,layers:layers.filter(l=>l.figures.length),zones,totalWork,multiplier,displacement,constant,
    byDivision:options.method==="layers"?undefined:combination(division),
    byLayers:options.method==="division"?undefined:combination(layers.flatMap(l=>l.figures)),direct:direct.mul(multiplier)};
}
export type VirtualWork = ReturnType<typeof solveVirtualWork>;

export function stiffnessCheck(value:number,limit:number) {
  if(!Number.isFinite(limit)||limit<=0)throw new Error("Допустимое значение должно быть положительным.");
  const usage=Math.abs(value)/limit;
  return {limit,usage,passes:usage<=1+8*Number.EPSILON,reserve:usage===0?null:1/usage};
}
