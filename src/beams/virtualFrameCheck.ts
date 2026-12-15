import {createEmptyProject,finalizeEmptyProject} from "../editor/projectActions";
import type {Project} from "../model";
import {analyzeProject} from "../solver";
import {populateBeamFrame} from "./beamProject";
import {substituteBeam} from "./beamStudy";
import type {BeamMotionSettings} from "./motionSettings";
import {Fraction} from "./rational";
import {mapBeam} from "./solveNormalizedBeam";
import type {VirtualWork} from "./virtualWork";

export function virtualFrameProject(work:VirtualWork,settings:BeamMotionSettings,basis?:{q:number;ell:number},initial?:Project) {
  const ell=basis?.ell??1;
  const input=basis?substituteBeam(work.real.input,basis.q,ell):mapBeam(work.real.input,v=>v.number(),v=>v.number());
  const x=work.x.number()*ell;
  const bounds=settings.zones.map(z=>({...z,end:Fraction.parse(z.end).number()*ell}));
  if(!bounds.length)bounds.push({end:input.length,elasticModulus:settings.elasticModulus,inertia:settings.inertia});
  const project=initial??finalizeEmptyProject(createEmptyProject());
  populateBeamFrame(project,input,[x,...bounds.map(z=>z.end)]);
  const {model}=project;
  for(const [i,b] of bounds.entries()){
    const id=`ei-${i}`;
    model.materials.push({id,name:id,elasticModulus:b.elasticModulus});
    const section=model.sections[0]!;
    model.sections.push({...section,id,name:section.name,inertiaZ:b.inertia});
  }
  const ends=new Map(model.nodes.map(node=>[node.id,node.x]));
  for(const member of model.elements){
    const index=bounds.findIndex(b=>ends.get(member.nodeJ)!<=b.end);
    member.materialId=`ei-${index}`;member.sectionId=member.materialId;
  }
  return project;
}

export function checkVirtualFrame(work:VirtualWork,settings:BeamMotionSettings,basis?:{q:number;ell:number}) {
  const project=virtualFrameProject(work,settings,basis);
  const {model}=project;
  const x=work.x.number()*(basis?.ell??1);
  const result=analyzeProject(project);
  if(!result.ok)return {message:result.diagnostics.map(item=>item.message).join(" ")};
  const joint=model.nodes.find(node=>node.x===x)!;
  const displacement=result.displacements.find(node=>node.nodeId===joint.id)!;
  if(settings.kind==="vertical")return {value:displacement.uy*settings.direction};
  if(!work.hinge)return {value:displacement.rz*settings.direction};
  const isLeft=settings.side==="left";
  const member=model.elements.find(e=>(isLeft?e.nodeJ:e.nodeI)===joint.id)!;
  const element=result.elements.find(e=>e.elementId===member.id)!;
  return {value:element.localDisplacements[isLeft?5:2]*settings.direction};
}
