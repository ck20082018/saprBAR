import {describe, expect, it} from "vitest";
import {beamExamples} from "./examples";
import {beamOrdinate, solveBeam, type BeamInput} from "./solveBeam";

const references = [
  {reactions:[16.9,3.38,-20.28], x:6.5, m:-57.122},
  {reactions:[4.8,21.6], x:1.2, m:6.48},
  {reactions:[0.825,0.2475], x:0, m:1.2375},
  {reactions:[29.64375,23.90625], x:1.59375, m:24.43517578125},
  {reactions:[3.575,3.575], x:1.1, m:-1.96625}
];

function calculated(input:BeamInput) {
  const result=solveBeam(input);
  if (!result.ok) throw new Error(result.message);
  return result;
}

describe("Статика балки",()=>{
  it.each(beamExamples)("$name: независимый эталон и баланс",({input})=>{
    const reference=references[beamExamples.findIndex(example=>example.input===input)]!;
    const result=calculated(input);
    expect(result.reactions).toHaveLength(reference.reactions.length);
    result.reactions.forEach((r,i)=>expect(r.value/1000).toBeCloseTo(reference.reactions[i]!,10));
    expect(result.peak.x).toBeCloseTo(reference.x,10);
    expect(result.peak.m/1000).toBeCloseTo(reference.m,10);
    result.residual.forEach(r=>expect(r).toBeCloseTo(0,8));
  });

  it("учитывает шарнир и обе ординаты у приложенной пары",()=>{
    const hinged=calculated(beamExamples[0]!.input);
    expect(hinged.intervals.find(i=>i.x===2.6)!.m).toBeCloseTo(0,8);
    const overhang=calculated(beamExamples[4]!.input);
    const left=overhang.intervals.find(i=>i.end===0.55)!;
    const right=overhang.intervals.find(i=>i.x===0.55)!;
    expect(beamOrdinate(left,0.55).m).toBeCloseTo(983.125,8);
    expect(right.m).toBeCloseTo(-983.125,8);
  });

  it("соблюдает суперпозицию реакций и ординат",()=>{
    const {input}=beamExamples[4]!;
    const all=calculated(input);
    const parts=input.loads.map((load,i)=>calculated({...input,loads:input.loads.map((l,j)=>({...l,value:i===j?load.value:0}))}));
    all.reactions.forEach((r,i)=>expect(r.value).toBeCloseTo(parts.reduce((sum,p)=>sum+p.reactions[i]!.value,0),8));
    all.intervals.forEach((interval,i)=>{
      expect(interval.q).toBeCloseTo(parts.reduce((sum,p)=>sum+p.intervals[i]!.q,0),8);
      expect(interval.m).toBeCloseTo(parts.reduce((sum,p)=>sum+p.intervals[i]!.m,0),8);
    });
  });

  it("отклоняет механизм, статическую неопределимость и неверный интервал",()=>{
    const {input}=beamExamples[3]!;
    expect(solveBeam({...input,hinges:[1,2],supports:[{x:3,fixed:true},{x:3.4,fixed:true}]}).ok).toBe(false);
    expect(solveBeam({...input,supports:[...input.supports,{x:1,fixed:false}]}).ok).toBe(false);
    expect(solveBeam({...input,loads:[{kind:"uniform",x:2,end:1,value:-1000}]}).ok).toBe(false);
  });
});
