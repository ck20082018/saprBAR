import {unzipSync} from "fflate";
import {expect,it} from "vitest";
import {importLegacyFiles} from "../legacy/importLegacy";
import {analyzeProject} from "../solver";
import {tableShaft,variants} from "./catalog";
import {exportShaftLegacy} from "./shaftLegacyProject";
import {solveTorsion} from "./solve";

it("переносит 61 вариант и контрольный вал с заделками в осевую модель через CN, LD и MD",()=>{
  const shafts=variants.map(row=>tableShaft(row));
  shafts.push({...shafts[0]!,fixed:true,bearings:[],unknown:-1,
    lengths:[1.2,1.2,.6],ratios:[1,2.5,2.5],moments:[0,8250,-16500,0],yieldStress:380e6,safety:2});
  const decoder=new TextDecoder("ibm866");
  for(const shaft of shafts){
    const expected=solveTorsion(shaft);
    const archive=unzipSync(exportShaftLegacy(shaft,expected,"SHAFT").bytes);
    expect(Object.keys(archive).sort()).toEqual(["SHAFT.CN","SHAFT.LD","SHAFT.MD"]);
    const file=(kind:string)=>{
      const name="SHAFT."+kind;
      return {name,text:decoder.decode(archive[name]!)};
    };
    const reopened=importLegacyFiles(file("CN"),file("LD"),file("MD"),{variant:"B",unitSystem:"SI"});
    if(!reopened.ok)throw Error(JSON.stringify(reopened.issues));
    expect(reopened.report.blockers).toEqual([]);
    const actual=analyzeProject(reopened.project);
    if(!actual.ok)throw Error(JSON.stringify(actual.diagnostics));
    expect(actual.reactions[0]!.fx).toBeCloseTo(-expected.left,6);
    expect(actual.reactions.at(-1)!.fx).toBeCloseTo(-expected.right,6);
    expected.segments.forEach((segment,i)=>{
      const {diagram}=actual.elements[i]!;
      expect(diagram[0]!.axialForce).toBeCloseTo(segment.torque,6);
      expect(diagram.at(-1)!.axialDisplacement).toBeCloseTo(segment.phi,12);
      expect(diagram[0]!.stressLower/1e6).toBeCloseTo(segment.stress/1e6,9);
      expect((actual.displacements[i+1]!.ux-actual.displacements[i]!.ux)/shaft.lengths[i]!).toBeCloseTo(segment.rate,12);
    });
  }
});
