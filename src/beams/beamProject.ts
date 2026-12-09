import {createEmptyProject,finalizeEmptyProject} from "../editor/projectActions";
import type {Project,Section} from "../model";
import {sectionForFrame} from "../sections/projectSection";
import {Fraction} from "./rational";
import {mapBeam} from "./solveNormalizedBeam";
import {substituteBeam,type BeamStudy} from "./beamStudy";
import {profileLabel,sectionNames,type SizedSection} from "./sizeBeam";

export function beamFrameProject(study: BeamStudy, section: SizedSection): Project {
  const input=study.mode==="si"?study.input:substituteBeam(mapBeam(study.input,Fraction.parse,Fraction.parse),study.q,study.ell);
  const project=finalizeEmptyProject(createEmptyProject());
  project.metadata.title=study.label||"Балка с подобранным сечением";
  project.metadata.description="Плоский изгиб. Для расчёта перемещений принят модуль Юнга стали 210 ГПа.";
  project.beamStudy=structuredClone(study);
  const {model}=project;
  const id=model.sections[0]!.id;
  let transferred:Section;
  if("profile" in section){
    // Section symmetry about the horizontal principal axis. Preserve nominal tabular A and Ix.
    transferred={id,name:`${sectionNames[section.kind]} ${profileLabel(section.profile)}`,area:section.area,
      inertiaZ:section.ix,yMinus:section.h/2,yPlus:section.h/2,source:{kind:"general"}};
  }else{
    transferred=sectionForFrame({version:1,name:sectionNames[section.kind],parts:[{
      id:"solid",name:sectionNames[section.kind],cut:false,x:0,y:0,angle:0,
      shape:section.kind==="circle"?{kind:"circle",radius:section.b/2}:{kind:"rectangle",width:section.b,height:section.h}
    }]},0,true,id);
  }
  model.sections=[transferred];
  const knots=[...new Set([0,input.length,...input.hinges,...input.supports.map(s=>s.x),
    ...input.loads.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])])].sort((a,b)=>a-b);
  model.nodes=knots.map((x,i)=>({x,y:0,id:`node-${i}`,number:i+1}));
  const nodes=new Map(model.nodes.map(node=>[node.x,node.id]));
  model.elements=knots.slice(0,-1).map((x,i)=>({id:`element-${i}`,number:i+1,nodeI:nodes.get(x)!,
    nodeJ:nodes.get(knots[i+1]!)!,materialId:model.materials[0]!.id,sectionId:id,
    releases:{rotationI:input.hinges.includes(x),rotationJ:false}}));
  const axialAnchor=input.supports.find(s=>s.fixed)??input.supports[0];
  model.supports=input.supports.map(s=>({nodeId:nodes.get(s.x)!,ux:s.fixed||s===axialAnchor,uy:true,rz:s.fixed}));
  const loadCase=project.loadCases[0]!;
  loadCase.nodalLoads=input.loads.flatMap((l,i)=>l.kind==="uniform"?[]:[{id:`nodal-${i}`,nodeId:nodes.get(l.x)!,
    fx:0,fy:l.kind==="force"?l.value:0,mz:l.kind==="couple"?l.value:0}]);
  loadCase.elementLoads=model.elements.flatMap((element,i)=>{
    const qy=input.loads.reduce((sum,l)=>l.kind==="uniform"&&l.x<=knots[i]!&&l.end>=knots[i+1]!?sum+l.value:sum,0);
    return qy?[{id:`uniform-${i}`,elementId:element.id,type:"uniform-local",qx:0,qy}]:[];
  });
  return project;
}
