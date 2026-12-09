import {expect,it} from "vitest";
import {variants,tableShaft} from "./catalog";
import {solveTorsion} from "./solve";

it("61 задание: баланс, независимое правое сечение, подбор по обоим условиям",()=>{
  expect(variants).toHaveLength(61);
  for(const row of variants){
    expect(row).toHaveLength(11);
    const s=tableShaft(row),r=solveTorsion(s);
    expect(r.balance).toBeCloseTo(0);
    r.segments.forEach((v,i)=>{
      expect(v.torque).toBe(-r.loads.slice(i+1).reduce((a,b)=>a+b,0)||0);
      expect(Math.abs(v.stress)).toBeLessThanOrEqual(r.allowable*(1+1e-12));
      expect(Math.abs(v.rate)).toBeLessThanOrEqual(s.twistLimit*(1+1e-12));
    });
  }
});
it("вариант 27: схема 3, M₃ = 6 кН·м",()=>{
  const row=variants[26]!,s=tableShaft(row),r=solveTorsion(s);
  expect(row).toEqual([3,-10,12,-14,6,32,52,42,62,800,2.3]);
  expect(s.lengths).toEqual([.32,.52,.42,.62,.42,.52]);
  expect(s.bearings).toEqual([0,5]);
  expect(r.loads[s.unknown]).toBe(6000);
  expect(r.segments.map(v=>v.torque/1000)).toEqual([0,-10,2,8,-6,-6]);
  expect(r.strength).toBeCloseTo(Math.cbrt(16*10000/(Math.PI*(800e6/4.6))),12);
  expect(r.diameter).toBeCloseTo((32*10000/(Math.PI*80e9*.007))**.25,12);
});
it("две заделки: ступенчатый вал, совместность и суперпозиция",()=>{
  const s={...tableShaft(variants[0]!),fixed:true,bearings:[],unknown:-1,lengths:[1.2,1.2,.6],ratios:[1,2.5,2.5],moments:[0,8250,-16500,0],yieldStress:380e6,safety:2},r=solveTorsion(s);
  // Правая часть вала, стр. 3: вычитаем поворот от M₁ из поворота от M₂.
  const right=5500*(3*(2+2/2.5**4)-1.5*2)/(2+3/2.5**4);
  const left=8250-right;
  expect(r.right).toBeCloseTo(right,10);
  expect(r.left).toBeCloseTo(left,10);
  expect(r.right/1000).toBeCloseTo(8.3517,4);
  expect(r.left/1000).toBeCloseTo(-.1017,4);
  expect(r.initial.map(v=>Math.sign(v.torque))).toEqual([-1,1,-1]);
  // Участок III определяет оба минимума. В рукописи по прочности около 30,62 мм.
  expect(r.strength).toBeCloseTo(Math.cbrt(16*right/(Math.PI*95e6))/2.5,12);
  expect(Math.abs(r.strength*1000-30.62)).toBeLessThan(.02);
  expect(r.diameter).toBeCloseTo((32*right/(Math.PI*80e9*.007))**.25/2.5,12);
  expect(r.diameter*1000).toBeCloseTo(44.4075,3);
  for(const [base,segments] of [[r.strength,r.initial],[r.diameter,r.segments]] as const){
    const t=[left,16500-right,-right];
    let angle=0;
    segments.forEach((v,i)=>{
      const radius=base*s.ratios[i]!/2;
      const j=Math.PI*radius**4/2;
      const rate=t[i]!/(80e9*j);
      expect(v.polarInertia).toBeCloseTo(j,14);
      expect(v.polarModulus).toBeCloseTo(j/radius,14);
      expect(v.stress).toBeCloseTo(t[i]!*radius/j,5);
      expect(v.rate).toBeCloseTo(rate,12);
      expect(v.increment).toBeCloseTo(rate*s.lengths[i]!,12);
      expect(v.angle).toBeCloseTo(angle,12);
      angle+=rate*s.lengths[i]!;
      expect(v.phi).toBeCloseTo(angle,12);
    });
    expect(segments.at(-1)!.phi).toBeCloseTo(0,12);
  }
  const a=solveTorsion({...s,moments:[0,8250,0,0]}),b=solveTorsion({...s,moments:[0,0,-16500,0]});
  expect(r.left).toBeCloseTo(a.left+b.left,8);
});
it("равномерный вал с центральным моментом: T = ±M/2, θ = T/GJ",()=>{
  const s={...tableShaft(variants[0]!),fixed:true,bearings:[],unknown:-1,lengths:[1,1],ratios:[1,1],moments:[0,1000,0]};
  const r=solveTorsion(s);
  expect(r.left).toBe(-500);expect(r.right).toBe(-500);
  expect(r.segments[0]!.angle).toBe(0);
  expect(r.segments[0]!.phi).toBeCloseTo(-500/(s.shear*Math.PI*r.diameter**4/32),12);
  expect(()=>solveTorsion({...s,shear:0})).toThrow();
});
