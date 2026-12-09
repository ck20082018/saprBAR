import {expect,it} from "vitest";
import {beamFamilies,beamFromMethodology} from "./methodology";
import {exactOrdinate,mapBeam,solveNormalizedBeam,studyBeam} from "./solveNormalizedBeam";
import {solveBeam,type BeamInput} from "./solveBeam";

function solve(input:BeamInput<string>) {
  const r=solveNormalizedBeam(input);
  if(!r.ok)throw new Error(r.message);
  return r;
}

it("exactly solves the analytical beam without q or ℓ",()=>{
  const r=solve(studyBeam);
  expect(r.reactions.map(v=>String(v.value))).toEqual(["9/8","-1/8"]);
  const [a,b,c]=r.intervals;
  expect(String(exactOrdinate(a!,a!.end.sub(a!.x)).m)).toBe("5/8");
  expect(String(b!.m)).toBe("13/8");
  expect(String(exactOrdinate(b!,b!.end.sub(b!.x)).q)).toBe("-15/8");
  expect(String(c!.q)).toBe("1/8");
  expect(r.extrema.map(v=>[String(v.x),String(v.m)])).toEqual([["9/8","209/128"]]);
  expect(String(r.peak.m)).toBe("209/128");
  expect(r.intervals.map(v=>String(v.end.sub(v.x)))).toEqual(["1","2","1"]);
});

it("matches the SI oracle for the methodology and satisfies exact equilibrium",()=>{
  beamFamilies.forEach((f,g)=>f.schemes.forEach((_,i)=>f.variants.forEach(([q,cm],v)=>{
    const r=solve(mapBeam(beamFromMethodology(g,i,v,true),String,String));
    const si=solveBeam(beamFromMethodology(g,i,v));
    if(!si.ok)throw new Error(si.message);
    const l=cm/100;
    expect(r.reactions.map(v=>v.value.number()).length).toBe(si.reactions.length);
    r.reactions.forEach((value,j)=>expect(value.value.number()*q*1000*(value.kind==="force"?l:l*l)).toBeCloseTo(si.reactions[j]!.value,7));
    expect(r.peak.m.abs().number()*q*1000*l*l).toBeCloseTo(Math.abs(si.peak.m),7);
    for(const row of r.equations){
      const residual=r.reactions.reduce((total,v,j)=>total.add(v.value.mul(row.coefficients[j]!)),row.constant);
      expect(residual.zero).toBe(true);
    }
    for(const hinge of r.input.hinges){
      expect(r.intervals.find(v=>v.x.cmp(hinge)===0)?.m.zero).toBe(true);
    }
  })));
});

it("preserves fractions in superposition and rejects mechanisms or invalid fractions",()=>{
  const left=solve({...studyBeam,loads:[studyBeam.loads[0]!]});
  const right=solve({...studyBeam,loads:studyBeam.loads.slice(1)});
  const all=solve(studyBeam);
  all.reactions.forEach((r,i)=>expect(left.reactions[i]!.value.add(right.reactions[i]!.value).cmp(r.value)).toBe(0));
  expect(solveNormalizedBeam({...studyBeam,length:"2/0"}).ok).toBe(false);
  expect(solveNormalizedBeam({...studyBeam,supports:[{x:"0",fixed:true},{x:"1",fixed:true}],hinges:["2","3"]}).ok).toBe(false);
});
