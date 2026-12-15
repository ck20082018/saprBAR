import {expect,it} from "vitest";
import {sizingExample} from "./examples";
import {parseProjectJson,serializeProject} from "../model/projectFormat";
import {defaultSizing,sizeBeam} from "./sizeBeam";
import {compareSections} from "./motionSizing";
import {checkVirtualFrame,virtualFrameProject} from "./virtualFrameCheck";
import {defaultMotion,demoMotion} from "./motionSettings";
import {solveNormalizedBeam} from "./solveNormalizedBeam";
import {solveVirtualWork,stiffnessCheck} from "./virtualWork";
import type {BeamInput} from "./solveBeam";

function solved(input:BeamInput<string>){
  const r=solveNormalizedBeam(input);
  if(!r.ok)throw new Error(r.message);
  return r;
}
const basis={q:12000,ell:1.25};

it("вариант 12: восемь фигур, точный интеграл, слои и МКЭ независимо",()=>{
  const work=solveVirtualWork(solved(sizingExample),demoMotion,basis);
  expect(work.unit.reactions.map(r=>String(r.value))).toEqual(["-1/12","7/12","1/2"]);
  expect(work.division.map(r=>String(r.area))).toEqual(["-3/2","-9/7","81/112","81/80","-9/20","-3/8","3/8","3/8"]);
  expect(work.division.map(r=>String(r.ordinate))).toEqual(["0","-1/21","-3/14","-3/10","-7/15","-1/3","1/3","1/3"]);
  expect(work.division[1]?.center?.toString()).toBe("11/7");
  expect(work.totalWork.toString()).toBe("3/16");
  expect(work.byDivision?.cmp(work.direct)).toBe(0);
  expect(work.byLayers?.cmp(work.direct)).toBe(0);
  expect(work.layers).toHaveLength(5);
  expect(work.displacement*1000).toBeCloseTo(1.8069618627,8);
  const frame=checkVirtualFrame(work,demoMotion,{q:12,ell:1.25});
  expect(frame.value).toBeCloseTo(work.displacement,12);
  expect(stiffnessCheck(work.displacement,7.5/1000).passes).toBe(true);
  expect(stiffnessCheck(work.displacement,7.5/250).limit*1000).toBe(30);
  expect(solveVirtualWork(work.real,{...demoMotion,direction:1},basis).displacement).toBe(-work.displacement);
  expect(solveVirtualWork(work.real,{...demoMotion,inertia:2*demoMotion.inertia},basis).displacement).toBe(work.displacement/2);
});

const cantilever=(load:BeamInput<string>["loads"][number]):BeamInput<string>=>({length:"4",supports:[{x:"0",fixed:true}],hinges:[],loads:[load]});
const motion={...defaultMotion,x:"4",elasticModulus:200e9,inertia:2e-5};
const ei=motion.elasticModulus*motion.inertia;
it("классические решения для консоли и шарнирно опёртой балки",()=>{
  const point=solved(cantilever({kind:"force",x:"4",value:"-3000"}));
  const w=solveVirtualWork(point,motion);
  expect(w.displacement).toBeCloseTo(3000*4**3/(3*ei),12);
  expect(w.division[0]?.center?.toString()).toBe("4/3");
  expect(w.division[0]?.area.toString()).toBe("-24000");
  expect(w.division[0]?.ordinate?.toString()).toBe("-8/3");
  expect(solveVirtualWork(point,{...motion,kind:"rotation"}).displacement).toBeCloseTo(3000*4**2/(2*ei),12);
  expect(solveVirtualWork(point,{...motion,x:"0"}).displacement).toBe(0);
  const uniform={kind:"uniform",x:"0",end:"4",value:"-3000"} as const;
  expect(solveVirtualWork(solved(cantilever(uniform)),motion).displacement).toBeCloseTo(3000*4**4/(8*ei),12);
  const couple=solved(cantilever({kind:"couple",x:"4",value:"-3000"}));
  expect(solveVirtualWork(couple,motion).displacement).toBeCloseTo(3000*4**2/(2*ei),12);
  const simply={length:"4",supports:[{x:"0",fixed:false},{x:"4",fixed:false}],hinges:[],loads:[uniform]};
  expect(solveVirtualWork(solved(simply),{...motion,x:"2"}).displacement).toBeCloseTo(5*3000*4**4/(384*ei),12);
  const central=solved({...simply,loads:[{kind:"force",x:"2",value:"-3000"}]});
  expect(solveVirtualWork(central,{...motion,x:"2"}).displacement).toBeCloseTo(3000*4**3/(48*ei),12);
});

it("переменная жёсткость и два односторонних поворота во внутреннем шарнире",()=>{
  const r=solved(cantilever({kind:"force",x:"4",value:"-3000"}));
  const settings={...motion,zones:[{end:"2",elasticModulus:motion.elasticModulus,inertia:2*motion.inertia},
    {end:"4",elasticModulus:motion.elasticModulus,inertia:motion.inertia}]};
  const work=solveVirtualWork(r,settings);
  expect(work.displacement).toBeCloseTo(3000*((4**3-2**3)/2+2**3)/(3*ei),12);
  expect(checkVirtualFrame(work,settings).value).toBeCloseTo(work.displacement,12);
  const original=solved(sizingExample);
  const left={...demoMotion,x:"8",kind:"rotation" as const};
  const right={...left,side:"right" as const};
  for(const settings of [left,right]){
    const w=solveVirtualWork(original,settings,basis);
    expect(checkVirtualFrame(w,settings,{q:12,ell:1.25}).value).toBeCloseTo(w.displacement,12);
  }
  expect(solveVirtualWork(original,left,basis).displacement).not.toBe(solveVirtualWork(original,right,basis).displacement);
});

it("слои распределённой нагрузки после её конца, скачки и иррациональный нуль",()=>{
  const r=solved({length:"4",supports:[{x:"0",fixed:true}],hinges:[],loads:[
    {kind:"uniform",x:"0",end:"3",value:"-3000"},{kind:"force",x:"4",value:"1000"},
    {kind:"couple",x:"1",value:"500"},{kind:"force",x:"2",value:"400"},
  ]});
  const w=solveVirtualWork(r,motion);
  expect(w.division.some(row=>row.approximate)).toBe(true);
  expect(w.byLayers?.cmp(w.direct)).toBe(0);
  expect(w.byDivision?.cmp(w.direct)).toBe(0);
  expect(checkVirtualFrame(w,motion).value).toBeCloseTo(w.displacement,12);
});

it("подбор по жёсткости и сохранение перемещений в совместимом проекте",()=>{
  const work=solveVirtualWork(solved(sizingExample),demoMotion,basis);
  const settings={...defaultSizing,tolerance:5,manualChannel:"20"};
  const moment=28.125e3;
  const sizing=sizeBeam(moment,settings);
  const comparison=compareSections(work,demoMotion.elasticModulus,.001,moment,settings,sizing.sections);
  expect(comparison.rows).toHaveLength(5);
  expect(comparison.rows.every(r=>!r.rigidity.passes)).toBe(true);
  expect(comparison.alternatives).toHaveLength(5);
  expect(comparison.alternatives.every(r=>r.rigidity.passes&&r.section.status!=="fail")).toBe(true);
  const project=virtualFrameProject(work,demoMotion,{q:12,ell:1.25});
  project.beamStudy={mode:"exact",input:sizingExample,q:12,ell:1.25,label:"Контроль",settings,selected:demoMotion.sectionKey,motion:demoMotion};
  const reopened=parseProjectJson(serializeProject(project));
  expect(reopened.beamStudy).toEqual(project.beamStudy);
  if(reopened.beamStudy)delete reopened.beamStudy.motion;
  expect(parseProjectJson(serializeProject(reopened)).beamStudy?.input).toEqual(sizingExample);
});
