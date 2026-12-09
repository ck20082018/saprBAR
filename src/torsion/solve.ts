export interface Shaft {
  lengths:number[]; ratios:number[]; moments:number[]; bearings:number[];
  fixed:boolean; unknown:number; shear:number; yieldStress:number; safety:number; twistLimit:number;
}

export function solveTorsion(s:Shaft) {
  const count=s.lengths.length;
  if(!count||s.ratios.length!==count||s.moments.length!==count+1||
    [...s.lengths,...s.ratios,s.shear,s.yieldStress,s.safety,s.twistLimit].some(v=>!Number.isFinite(v)||v<=0)||
    !s.moments.every(Number.isFinite)||(!s.fixed&&(!Number.isInteger(s.unknown)||s.unknown<0||s.unknown>count)))
    throw Error("Проверьте моменты и положительные значения длин, диаметровых отношений и свойств материала.");
  const loads=[...s.moments];
  if(!s.fixed){
    loads[s.unknown]=0;
    loads[s.unknown]=-loads.reduce((a,b)=>a+b,0);
  }
  // Equilibrium and compatibility, see docs/torsion.md.
  let running=0;
  const partial=s.lengths.map((_,i)=>running+=loads[i]!);
  const weights=s.lengths.map((l,i)=>l/s.ratios[i]!**4);
  const left=s.fixed?-partial.reduce((sum,t,i)=>sum+t*weights[i]!,0)/weights.reduce((a,b)=>a+b,0):0;
  const right=s.fixed?-left-loads.reduce((a,b)=>a+b,0):0;
  const torques=partial.map(t=>t+left);
  const allowable=s.yieldStress/(2*s.safety);
  const strengthBySegment=torques.map((t,i)=>Math.cbrt(16*Math.abs(t)/(Math.PI*allowable*s.ratios[i]!**3)));
  const rigidityBySegment=torques.map((t,i)=>(32*Math.abs(t)/(Math.PI*s.shear*s.twistLimit*s.ratios[i]!**4))**0.25);
  const strength=Math.max(...strengthBySegment);
  const rigidity=Math.max(...rigidityBySegment);
  const diameter=Math.max(strength,rigidity);
  if(diameter===0)throw Error("При нулевой нагрузке условия прочности и жёсткости не определяют положительный диаметр.");
  function fields(base:number){
    let x=0,phi=0;
    return torques.map((torque,i)=>{
      const d=base*s.ratios[i]!;
      const polarInertia=Math.PI*d**4/32, polarModulus=Math.PI*d**3/16;
      const rate=torque/(s.shear*polarInertia), increment=rate*s.lengths[i]!;
      const start=x,angle=phi;
      x+=s.lengths[i]!;phi+=increment;
      return {start,end:x,torque,d,polarInertia,polarModulus,stress:torque/polarModulus,rate,increment,angle,phi};
    });
  }
  const initial=fields(strength),segments=fields(diameter);
  const balance=left+right+loads.reduce((a,b)=>a+b,0);
  if(![...loads,left,right,allowable,strength,rigidity,diameter,balance,...initial.flatMap(Object.values),...segments.flatMap(Object.values)].every(Number.isFinite)||
    Math.abs(balance)>1e-10*Math.max(1,...loads.map(Math.abs))||
    (s.fixed&&[initial,segments].some(stage=>Math.abs(stage[count-1]!.phi)>1e-10*Math.max(1,...stage.map(v=>Math.abs(v.angle))))))
    throw Error("Численная проверка результата не пройдена.");
  return {loads,left,right,partial,weights,allowable,strengthBySegment,rigidityBySegment,strength,rigidity,diameter,initial,segments,balance};
}

export type TorsionResult = ReturnType<typeof solveTorsion>;
