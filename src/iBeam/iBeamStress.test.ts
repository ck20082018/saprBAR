import {expect,it} from "vitest";
import {catalog} from "../beams/profileCatalog";
import {shearAt,solveIBeam} from "./iBeamStress";

const profiles=catalog["8239-72"];
const p=profiles.find(p=>p.number==="22")!;
const loads={moment:42190,shear:19650,allowableSigma:180e6};

it("подбирает положительный M по крайним ординатам эпюры для всех профилей",()=>{
  const automatic=solveIBeam(p,{...loads,moment:"auto"});
  expect(automatic.loads.moment).toBeCloseTo(41727.27272727273,8);
  expect(automatic.tauMax).toBe(solveIBeam(p,loads).tauMax);
  for(const profile of profiles){
    const result=solveIBeam(profile,{...loads,moment:"auto",sigmaTolerance:15});
    expect(result.sigmaTop/1e6).toBeCloseTo(-180,10);
    expect(result.loads.moment).toBeGreaterThan(0);
    const doubled=solveIBeam(profile,{...loads,moment:"auto",allowableSigma:360e6});
    expect(doubled.loads.moment).toBe(2*result.loads.moment);
  }
  expect(()=>solveIBeam(p,{...loads,moment:"auto",allowableSigma:0})).toThrow("[σ]");
});

it("подбирает минимальный k по модулю τ и учитывает ручной ввод",()=>{
  // При Sₓ = 1 см³, Iₓ = 100 см⁴ и d = 10 мм каждый кН даёт 0,1 МПа.
  const profile={...p,sx:1e-6,ix:1e-6,d:0.01,b:0.02,h:0.04,t:0.002};
  const check=(shear:number,tauFactor?:number)=>solveIBeam(profile,{
    ...loads,shear,allowableSigma:100e6,...(tauFactor===undefined?{}:{tauFactor}),
  }).tauCheck;
  expect(check(0)).toMatchObject({factor:0.5,ok:true,allowableTau:50e6});
  expect(check(-550000).factor).toBeCloseTo(0.55,12);
  expect(check(-550000).allowableTau).toBeCloseTo(55e6,5);
  expect(check(600000).ok).toBe(true);
  expect(check(600001)).toMatchObject({optimalFactor:null,factor:0.6,ok:false});
  expect(check(550000,0.51)).toMatchObject({factor:0.51,ok:false});
  expect(check(550000,0.6)).toMatchObject({factor:0.6,ok:true});
  for(const k of [0.49,0.61,NaN]) expect(()=>check(0,k)).toThrow("коэффициент");
});

it("воспроизводит контроль № 22 с раздельными значениями по сторонам стыка",()=>{
  const r=solveIBeam(p,loads);
  expect(p.area*1e4).toBeCloseTo(30.6,10);
  expect(r.flangeMoment*1e6).toBeCloseTo(101.10705,8);
  expect(r.sigmaMax/1e6).toBeCloseTo(181.853448,5);
  expect(r.delta).toBeCloseTo(1.029693,5);
  expect(r.sigmaTop/1e6).toBeCloseTo(-181.996078,5);
  expect(r.loads.shear).toBe(19650);
  expect(r.tauFlange/1e6).toBeCloseTo(0.7082900294,5);
  expect(r.tauWeb/1e6).toBeCloseTo(14.4281302288,5);
  expect(r.tauMax/1e6).toBeCloseTo(18.6938997821,5);
  expect(r.tauWeb/r.tauFlange).toBeCloseTo(110/5.4,10);
});

it("строит непрерывные ветви по обе стороны скачков для всех 23 профилей",()=>{
  expect(profiles).toHaveLength(23);
  for(const p of profiles){
    const r=solveIBeam(p,loads);
    expect(shearAt(r,r.c,"flange")).toBe(0);
    expect(shearAt(r,-r.c,"flange")).toBe(0);
    expect(shearAt(r,r.webEdge,"flange")).toBeCloseTo(r.tauFlange,7);
    expect(shearAt(r,-r.webEdge,"web")).toBeCloseTo(r.tauWeb,7);
    expect(shearAt(r,0,"web")).toBe(r.tauMax);
    expect(r.tauMax).toBeGreaterThan(r.tauWeb);
    expect(r.tauWeb).toBeGreaterThan(r.tauFlange);
  }
  expect(solveIBeam(profiles.find(p=>p.number==="22а")!,loads).sigmaMax).toBeLessThan(180e6);
});

it("сохраняет знак и масштаб нагрузок, обрабатывает нуль и проверяет ввод",()=>{
  const reversed=solveIBeam(p,{...loads,moment:-2*loads.moment,shear:-2*loads.shear});
  const direct=solveIBeam(p,loads);
  expect(reversed.sigmaTop).toBe(-2*direct.sigmaTop);
  expect(reversed.tauMax).toBe(-2*direct.tauMax);
  expect(reversed.sigmaMax).toBe(2*direct.sigmaMax);
  expect(solveIBeam(p,{...loads,moment:0,shear:0})).toMatchObject({sigmaMax:0,tauMax:0});
  expect(()=>solveIBeam(p,{...loads,moment:NaN})).toThrow("момента");
  expect(()=>solveIBeam(p,{...loads,allowableSigma:0})).toThrow("Допускаемое напряжение [σ]");
});

it("проверяет строгую прочность отдельно от одностороннего учебного допуска",()=>{
  const strict=solveIBeam(p,loads);
  expect(strict).toMatchObject({sigmaOK:false,fit:null});
  const admitted=solveIBeam(p,{...loads,sigmaTolerance:5});
  expect(admitted).toMatchObject({sigmaOK:false,fit:{percent:5,maximum:189e6,status:"within"}});
  expect(admitted.delta).toBeCloseTo(1.029693,5);
  expect(admitted.tauMax).toBe(strict.tauMax);

  const withStress=(sigma:number)=>solveIBeam(p,{...loads,moment:sigma*p.wx,sigmaTolerance:5});
  expect(withStress(0)).toMatchObject({sigmaOK:true,fit:{status:"within"}});
  expect(withStress(170e6)).toMatchObject({sigmaOK:true,fit:{status:"within"}});
  expect(withStress(189e6)).toMatchObject({sigmaOK:false,fit:{status:"within"}});
  expect(withStress(189000000.1)).toMatchObject({sigmaOK:false,fit:{status:"above"}});
});
