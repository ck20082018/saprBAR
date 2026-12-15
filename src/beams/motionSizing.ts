import {checkBending,eligibleProfiles,type SectionKind,type SizedSection,type SizingSettings} from "./sizeBeam";
import {stiffnessCheck,type VirtualWork} from "./virtualWork";

export function compareSections(work:VirtualWork,elasticModulus:number,limit:number,moment:number,
  settings:SizingSettings,sections:SizedSection[]) {
  const displacement=(ix:number)=>work.totalWork.mul(work.multiplier).number()/(elasticModulus*ix);
  const check=(section:SizedSection)=>{
    const value=displacement(section.ix);
    return {section,value,rigidity:stiffnessCheck(value,limit)};
  };
  const rows=sections.map(check);
  const requiredIx=Math.abs(work.totalWork.mul(work.multiplier).number())/(elasticModulus*limit);
  const alternatives=rows.flatMap(row=>{
    if(row.rigidity.passes&&row.section.status!=="fail")return [];
    const source=row.section;
    if("profile" in source){
      return eligibleProfiles(settings,source.kind).filter(p=>p.area>=source.area).map(profile=>{
        const bending=checkBending(moment,profile.wx,settings.allowable,settings.tolerance);
        return check({...profile,profile,key:`${profile.standard}:${profile.number}`,kind:source.kind,
          efficiency:profile.wx/profile.area,...bending});
      }).filter(r=>r.section.status!=="fail"&&r.rigidity.passes).sort((a,b)=>a.section.area-b.section.area||a.section.wx-b.section.wx).slice(0,1);
    }
    const requested=Math.max(source.b,source.b*(requiredIx/source.ix)**.25);
    const b=settings.step?Math.max(requested,Math.ceil(requested/settings.step)*settings.step):requested;
    const k=b/source.b,wx=source.wx*k**3,ix=source.ix*k**4,area=source.area*k**2;
    return [check({...source,b,h:source.h*k,area,wx,ix,efficiency:wx/area,...checkBending(moment,wx,settings.allowable,settings.tolerance)})];
  });
  const missing=rows.filter(r=>!r.rigidity.passes||r.section.status==="fail")
    .map(r=>r.section.kind).filter((kind:SectionKind)=>!alternatives.some(a=>a.section.kind===kind));
  return {rows,alternatives,missing};
}
export type MotionSizing = ReturnType<typeof compareSections>;
