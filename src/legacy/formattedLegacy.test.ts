import {readFileSync} from "node:fs";
import {strFromU8,unzipSync} from "fflate";
import {expect,it} from "vitest";
import {beamFrameProject} from "../beams/beamProject";
import {sizingExample} from "../beams/examples";
import {catalog} from "../beams/profileCatalog";
import {defaultSizing,sizeBeam} from "../beams/sizeBeam";
import {analyzeProject} from "../solver";
import {exportLegacySI} from "./exportLegacy";
import {archiveLegacyFiles,exportLegacyZip} from "./exportLegacyZip";
import {importLegacyFiles} from "./importLegacy";
import {RecordReader} from "./parser";

it("архивирует оформленную балку в CP866 без изменения числовых записей, включая XD и QS",()=>{
  const profile=catalog["8239-72"].find(row=>row.number==="22")!;
  const source=beamFrameProject({
    mode:"exact",input:{...sizingExample,loads:[...sizingExample.loads,{kind:"uniform",x:"2",end:"5",value:"-1/2"}]},
    q:12,ell:1.25,settings:defaultSizing,label:"Балка",selected:"8239-72:22",
  },profile);
  const props={thermalExpansion:1.2e-5,tensionMPa:180,compressionMPa:180};
  const numeric=exportLegacySI(source,"BEAM",7850,props);
  const {files,bytes}=exportLegacyZip(source,"BEAM",7850,props,"formatted");
  const entries=unzipSync(bytes);
  const decoder=new TextDecoder("ibm866");
  expect(Object.keys(entries).sort()).toEqual(["BEAM.CN","BEAM.LD","BEAM.MD"]);
  for(const kind of ["CN","LD","MD"] as const){
    const text=decoder.decode(entries[files[kind].name]!);
    expect(text).toBe(files[kind].text);
    expect(text).toMatch(new RegExp(`^${kind}: BEAM\\.${kind}\\r\\n`));
    const numbers=(file:typeof files[typeof kind])=>new RecordReader(kind,file).records.map(record=>record.values);
    expect(numbers(files[kind])).toEqual(numbers(numeric[kind]));
  }
  expect(files.CN.text).toContain("XD(ND,0:2)");
  expect(files.LD.text).toContain("-6000");
  expect(files.MD.text).toContain("Массив MS[NS]");
  expect(strFromU8(entries["BEAM.MD"]!,true)).not.toContain("Массив");
  const actual=importLegacyFiles(files.CN,files.LD,files.MD,{variant:"B",unitSystem:"SI"});
  expect(actual.ok).toBe(true);
  if(!actual.ok)throw new Error(JSON.stringify(actual.issues));
  expect(actual.project.model.elements.filter(e=>e.releases.rotationI)).toHaveLength(1);
  const old=analyzeProject(source),reopened=analyzeProject(actual.project);
  if(!old.ok||!reopened.ok)throw new Error("Балка не рассчиталась.");
  expect(reopened.reactions.map(r=>r.fy)).toEqual(old.reactions.map(r=>r.fy));
  expect(reopened.displacements.map(r=>r.uy)).toEqual(old.displacements.map(r=>r.uy));
});

it("воспроизводит балку GOLOLAB4 по снимкам САПР‑БАР 3.0 и сохраняет знаки LD",()=>{
  const read=(kind:"CN"|"LD"|"MD")=>{
    const name="GOLOLAB4."+kind;
    return {name,text:readFileSync(new URL("../../tests/fixtures/saprbar-gololab4-transcribed/"+name,import.meta.url),"utf8")};
  };
  const options={variant:"B",unitSystem:"SI"} as const;
  const source=importLegacyFiles(read("CN"),read("LD"),read("MD"),options);
  if(!source.ok)throw new Error(JSON.stringify(source.issues));
  expect(source.report.blockers).toEqual([]);
  expect(source.project.loadCases[0]!.nodalLoads.map(load=>load.mz)).toEqual([-10080,30240,20160,-10080]);

  const {files}=exportLegacyZip(source.project,"GOLOLAB4",7850,
    {thermalExpansion:1.2e-5,tensionMPa:100,compressionMPa:100},"formatted");
  const values=(kind:"LD"|"MD",file:ReturnType<typeof read>)=>new RecordReader(kind,file).records.map(row=>row.values);
  expect(values("LD",files.LD)).toEqual(values("LD",read("LD")));
  expect(values("MD",files.MD)).toEqual(values("MD",read("MD")));
  const reopened=importLegacyFiles(files.CN,files.LD,files.MD,options);
  if(!reopened.ok)throw new Error(JSON.stringify(reopened.issues));
  for(const project of [source.project,reopened.project]){
    const result=analyzeProject(project);
    if(!result.ok)throw new Error(JSON.stringify(result.diagnostics));

    // Сумма вертикальных нагрузок 159600 Н, их момент относительно x=0
    // равен −690480 Н·м. Четыре пары дают +30240 Н·м, R_B приложена в x=6 м.
    expect(result.reactions[0]!.fy).toBeCloseTo(49560,6);
    expect(result.reactions[1]!.fy).toBeCloseTo(110040,6);
    expect(result.equilibrium.relativeResidual).toBeLessThan(1e-9);
    const [first,second,third]=result.elements.map(element=>element.diagram);
    expect(first![0]!.shearForce).toBeCloseTo(49560,6);
    expect(first!.at(-1)!.shearForce).toBeCloseTo(-26040,6);
    expect(second!.at(-1)!.shearForce).toBeCloseTo(-59640,6);
    expect(third![0]!.shearForce).toBeCloseTo(50400,6);
    expect(third!.at(-1)!.shearForce).toBeCloseTo(0,6);
    expect(second!.at(-1)!.bendingMoment).toBeCloseTo(-80640,6);
    expect(third![0]!.bendingMoment).toBeCloseTo(-100800,6);
    expect(Math.max(...result.elements.flatMap(element=>element.diagram.map(point=>Math.abs(point.bendingMoment))))).toBeCloseTo(100800,6);
    expect(third![0]!.stressLower/1e6).toBeCloseTo(-100,8);
    expect(third![0]!.stressUpper/1e6).toBeCloseTo(100,8);
  }
});

it("экспортирует три лабораторных сечения и архивирует изменённые записи",()=>{
  const settings={...defaultSizing,laboratoryOnly:true};
  const {sections}=sizeBeam(42200,settings);
  expect(sections.map(section=>section.kind)).toEqual(["circle","square","rectangle"]);
  for(const [index,section] of sections.entries()){
    const source=beamFrameProject({
      mode:"exact",input:sizingExample,q:12,ell:1.25,settings,label:"Лабораторная",selected:section.key,
    },section);
    const files=exportLegacySI(source,"LAB",7850,
      {thermalExpansion:1.2e-5,tensionMPa:180,compressionMPa:180},"formatted");
    const records=new RecordReader("CN",files.CN).records;
    const [nr,ns]=records[0]!.values;
    const xc=records[1+nr!+ns!]!.values;
    expect(xc[0]).toBe(index===0?2:3);
    const result=importLegacyFiles(files.CN,files.LD,files.MD,{variant:"B",unitSystem:"SI"});
    if(!result.ok)throw Error(JSON.stringify(result.issues));
    expect(result.project.model.sections[0]!.inertiaZ).toBeCloseTo(section.ix,14);
    files.MD.text=files.MD.text.replace("9.81","9.79");
    const changed=new TextDecoder("ibm866").decode(unzipSync(archiveLegacyFiles(files,"formatted").bytes)["LAB.MD"]);
    expect(changed).toBe(files.MD.text);
  }
});
