import {createEmptyProject,finalizeEmptyProject} from "../editor/projectActions";
import {exportLegacyZip} from "../legacy/exportLegacyZip";
import type {Shaft,TorsionResult} from "./solve";

export function exportShaftLegacy(shaft:Shaft,result:TorsionResult,basename:string){
  const project=finalizeEmptyProject(createEmptyProject());
  const {model}=project;
  const segments=result.segments;
  const end=segments.length;
  // Exact axial analogy for linear torsion, see docs/torsion.md. Scale a = 1 m.
  const scale=1;
  model.nodes=[0,...segments.map(segment=>segment.end)].map((x,i)=>({id:`node-${i}`,number:i+1,x,y:0}));
  model.materials=segments.map((segment,i)=>({
    id:`material-${i}`,name:`Участок ${i+1}`,
    elasticModulus:shaft.shear*segment.polarInertia/(scale*segment.polarModulus),
  }));
  model.sections=segments.map((segment,i)=>({
    id:`section-${i}`,name:`Участок ${i+1}`,
    area:segment.polarModulus/scale,inertiaZ:segment.polarInertia/2,
    yMinus:segment.d/2,yPlus:segment.d/2,source:{kind:"general"},
  }));
  model.elements=segments.map((_,i)=>({
    id:`element-${i}`,number:i+1,nodeI:model.nodes[i]!.id,nodeJ:model.nodes[i+1]!.id,
    materialId:model.materials[i]!.id,sectionId:model.sections[i]!.id,
    releases:{rotationI:false,rotationJ:false},
  }));
  model.supports=model.nodes.map((node,i)=>({nodeId:node.id,ux:i===0||(shaft.fixed&&i===end),uy:true,rz:true}));
  project.loadCases[0]!.nodalLoads=result.loads.flatMap((moment,i)=>moment===0?[]:[{
    id:`load-${i}`,nodeId:model.nodes[i]!.id,fx:-moment/scale,fy:0,mz:0,
  }]);
  const allowableMPa=result.allowable/1e6;
  return exportLegacyZip(project,basename,7850,
    {thermalExpansion:1.2e-5,tensionMPa:allowableMPa,compressionMPa:allowableMPa},"formatted");
}
