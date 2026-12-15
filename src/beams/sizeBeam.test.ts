import {describe,expect,it} from "vitest";
import {analyzeProject} from "../solver";
import {parseProjectJson,serializeProject} from "../model";
import {beamFeatures} from "./beamFeatures";
import {beamFrameProject} from "./beamProject";
import {beamOrdinate,solveBeam} from "./solveBeam";
import {mapBeam,solveNormalizedBeam,studyBeam} from "./solveNormalizedBeam";
import {substituteBeam,type BeamStudy} from "./beamStudy";
import {sizingExample} from "./examples";
import {checkBending,defaultSizing,sizeBeam} from "./sizeBeam";
import {catalog} from "./profileCatalog";

const moment=28125;
const base={...defaultSizing};
function control(){
  const exact=solveNormalizedBeam(sizingExample);
  if(!exact.ok)throw new Error(exact.message);
  const input=substituteBeam(exact.input,12,1.25);
  const si=solveBeam(input);
  if(!si.ok)throw new Error(si.message);
  return {exact,si,input};
}
describe("РГР · вариант № 12",()=>{
  it("совпадает с независимым балансом частей балки и методом сечений",()=>{
    const {exact,si}=control();
    // ΣM_C справа: R_D·2 = F·1. Слева: −7R_A−R_B+4F+M₀=0.
    // ΣY: R_A+R_B=2F−R_D. Коэффициенты в qℓ и qℓ².
    const d=1.5/2, a=(4*1.5+1.5-(3-d))/6, b=3-d-a;
    expect([a,b,d]).toEqual([7/8,11/8,3/4]);
    expect(exact.reactions.map(v=>String(v.value))).toEqual(["7/8","11/8","3/4"]);
    si.reactions.forEach((v,i)=>expect(v.value).toBeCloseTo([a,b,d][i]!*15000,7));
    expect(exact.intervals.map(v=>String(v.q))).toEqual(["0","7/8","-5/8","3/4","3/4","-3/4"]);
    expect(exact.intervals.map(v=>String(v.m))).toEqual(["-3/2","-3/2","9/8","-3/4","0","3/4"]);
    expect(beamOrdinate(si.intervals[5]!,1.25).m).toBeCloseTo(0,7);
    expect(si.peak.m).toBe(-moment);
    const intervals=exact.intervals.map(v=>({x:v.x.number(),end:v.end.number(),q:v.q.number(),m:v.m.number(),p:v.p.number()}));
    const features=beamFeatures(intervals,{x:0,m:-1.5},exact);
    expect(features.zeros.map(p=>String(p.exact))).toEqual(["19/7","29/5","8","10"]);
    expect(features.extrema).toEqual([]);
    expect(features.ranges.map(r=>[r.start.x,r.end.x])).toEqual([[0,1]]);
  });

  it("считает Wₓ в СИ, все пять сечений и переключает учебный допуск",()=>{
    const strict=sizeBeam(-moment,base), study=sizeBeam(moment,{...base,tolerance:5});
    expect(strict.required*1e6).toBeCloseTo(156.25,10);
    expect(strict.sections).toHaveLength(5);
    const [circle,square,rectangle]=strict.solids;
    expect(circle!.b*100).toBeCloseTo(11.67544325,7);
    expect(circle!.area*1e4).toBeCloseTo(107.06231646,7);
    expect(circle!.ix).toBeCloseTo(Math.PI*circle!.b**4/64,13);
    expect(square!.b*100).toBeCloseTo(9.78716910,7);
    expect(square!.area*1e4).toBeCloseTo(95.78867905,7);
    expect(rectangle!.b*100).toBeCloseTo(6.16553019,7);
    expect(rectangle!.h*100).toBeCloseTo(12.33106037,7);
    expect(rectangle!.area*1e4).toBeCloseTo(76.02752494,7);
    expect(strict.channel.rejected?.profile.number).toBe("20");
    expect(strict.channel.selected?.profile.number).toBe("20а");
    expect(strict.channel.selected?.stress).toBeCloseTo(28125/(167e-6),6);
    expect(study.channel.selected?.profile.number).toBe("20");
    expect(study.channel.selected?.stress).toBeCloseTo(185.0328947368e6,3);
    expect(study.channel.selected?.delta).toBeCloseTo(2.79605263,7);
    expect(study.channel.selected?.status).toBe("tolerance");
    expect(study.best?.key).toBe("8240-72:20");
    expect(study.iBeam.selected?.profile.number).toBe("18а");
    expect(study.iBeam.selected?.stress).toBeCloseTo(28125/(159e-6),6);
    expect(study.iBeam.selected?.status).toBe("strict");
  });

  it("передаёт точные A, Iₓ, шарнир и настройки в рамную задачу и обратно через JSON",()=>{
    const result=sizeBeam(moment,base);
    const section=result.channel.selected!;
    const study:BeamStudy={settings:base,selected:section.key,label:"РГР · вариант № 12",mode:"exact",input:sizingExample,q:12,ell:1.25};
    const project=parseProjectJson(serializeProject(beamFrameProject(study,section)));
    expect(project.beamStudy).toEqual(study);
    expect(project.model.sections[0]).toMatchObject({area:section.area,inertiaZ:section.ix,yPlus:.1,yMinus:.1});
    expect(project.model.elements.filter(e=>e.releases.rotationI)).toHaveLength(1);
    const frame=analyzeProject(project);
    if(!frame.ok)throw new Error(JSON.stringify(frame.diagnostics));
    expect(frame.reactions.filter(r=>r.fy!==0).map(r=>r.fy)).toEqual(expect.arrayContaining([
      expect.closeTo(13125,6),expect.closeTo(20625,6),expect.closeTo(11250,6),
    ]));
    expect(()=>parseProjectJson(JSON.stringify({...project,beamStudy:{...study,ell:0}}))).toThrow("beamStudy");
    delete project.beamStudy;
    expect(parseProjectJson(serializeProject(project)).beamStudy).toBeUndefined();
  });
});

it("проверяет пределы, ручной отказ, нулевой момент, округление вверх и h/b",()=>{
  expect(checkBending(18000,1e-4,180e6,0).status).toBe("strict");
  expect(checkBending(18900,1e-4,180e6,5).status).toBe("tolerance");
  expect(checkBending(18901,1e-4,180e6,5).status).toBe("fail");
  expect(sizeBeam(1e8,base).channel.selected).toBeUndefined();
  expect(sizeBeam(moment,{...base,manualChannel:"20"}).channel.selected?.status).toBe("fail");
  const rect=sizeBeam(moment,{...base,ratio:3,step:.005}).solids[2]!;
  expect(rect.h/rect.b).toBeCloseTo(3);
  expect(rect.b).toBeGreaterThanOrEqual(rect.min);
  expect(rect.b/.005).toBeCloseTo(Math.round(rect.b/.005),10);
  expect(rect.wx).toBeGreaterThanOrEqual(156.25e-6);
  expect(sizeBeam(0,base)).toMatchObject({required:0,solids:[],best:undefined});
});

it("обнаруживает точный максимум между точками дискретной отрисовки",()=>{
  const solved=solveNormalizedBeam(studyBeam);
  if(!solved.ok)throw new Error(solved.message);
  const input=mapBeam(solved.input,v=>v.number(),v=>v.number());
  const si=solveBeam(input);
  if(!si.ok)throw new Error(si.message);
  expect(si.peak.x).toBeCloseTo(9/8,12);
  expect(si.peak.m).toBeCloseTo(209/128,12);
  expect(beamFeatures(si.intervals,si.peak).extrema.map(v=>v.x)).toEqual([9/8]);
});

it("редакции и серии сортамента изолированы, табличные величины переданы в СИ",()=>{
  expect(Object.values(catalog).map(v=>v.length)).toEqual([23,17,22,78]);
  expect(catalog["8239-89"].some(v=>v.number==="18а")).toBe(false);
  expect(new Set(catalog["8240-97"].map(v=>v.series))).toEqual(new Set(["У","П","Э","Л","С"]));
  for (const rows of Object.values(catalog)){
    expect(new Set(rows.map(v=>v.number)).size).toBe(rows.length);
    for(const p of rows){
      expect(p.wx).toBeGreaterThan(0);
      expect(Math.abs(p.ix/(p.h/2)/p.wx-1)).toBeLessThan(.02);
    }
  }
});

it("различает нули внутри и на концах и не объявляет разгруженную балку опасной",()=>{
  const {si}=control();
  const result=beamFeatures(si.intervals,si.peak);
  expect(result.boundaryZeros.map(p=>p.x)).toEqual([12.5]);
  const unloaded=solveBeam({length:2,supports:[{x:0,fixed:false},{x:2,fixed:false}],loads:[],hinges:[]});
  if(!unloaded.ok)throw new Error(unloaded.message);
  const empty=beamFeatures(unloaded.intervals,unloaded.peak);
  expect(empty.zeroRanges).toHaveLength(1);
  expect(empty.ranges).toHaveLength(0);
  expect(empty.peaks).toHaveLength(0);
});

it("учитывает оба знака допуска при подборе и сохраняет запас прочности",()=>{
  const desired=moment/(159.5e-6);
  const automatic=sizeBeam(moment,{...base,allowable:desired,tolerance:5}).channel.automatic;
  expect(automatic?.profile.number).toBe("20а");
  expect(automatic?.delta).toBeCloseTo((159.5/167-1)*100,10);
  expect(automatic?.inBand).toBe(true);
  const smaller=checkBending(moment,152e-6,desired,5);
  expect(smaller).toMatchObject({status:"tolerance",inBand:true});
  expect(smaller.delta).toBeGreaterThan(Math.abs(automatic!.delta));
  expect(checkBending(17100,1e-4,180e6,5)).toMatchObject({status:"strict",inBand:true});
  expect(checkBending(17099,1e-4,180e6,5)).toMatchObject({status:"strict",inBand:false});
  expect(checkBending(18901,1e-4,180e6,5)).toMatchObject({status:"fail",inBand:false});
  expect(sizeBeam(moment,{...base,tolerance:1}).channel.automatic).toMatchObject({inBand:false,status:"strict"});
});
