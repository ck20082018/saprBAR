import {catalog,type ChannelStandard,type IBeamStandard,type RolledProfile} from "./profileCatalog";

export type SolidKind = "circle" | "square" | "rectangle";
export type SectionKind = SolidKind | "channel" | "iBeam";
export interface SizingSettings {
  allowable: number; tolerance: number; ratio: number; step: number;
  channel: ChannelStandard; iBeam: IBeamStandard; channelSeries: string;
  manualChannel: string; manualIBeam: string;
  laboratoryOnly?: boolean;
}
export const defaultSizing: SizingSettings = {
  allowable:180e6,tolerance:0,ratio:2,step:0,
  channel:"8240-72",iBeam:"8239-72",channelSeries:"",manualChannel:"",manualIBeam:"",
};
export const sectionNames = {
  circle:"Круг", square:"Квадрат", rectangle:"Прямоугольник", channel:"Швеллер", iBeam:"Двутавр",
} as const;

type SectionProperties = {b:number;h:number;area:number;ix:number;wx:number};
export function checkBending(moment: number, wx: number, allowable: number, tolerance: number) {
  const stress = Math.abs(moment)/wx;
  const delta = (stress/allowable-1)*100;
  const within = (limit:number) => Number.isFinite(stress)&&stress/limit<=1+8*Number.EPSILON;
  const status: "strict"|"tolerance"|"fail" = within(allowable)?"strict":within(allowable*(1+tolerance/100))?"tolerance":"fail";
  const inBand = Number.isFinite(stress)&&Math.abs(stress/allowable-1)<=tolerance/100+8*Number.EPSILON;
  return {stress,delta,status,inBand};
}

function evaluated(properties: SectionProperties, moment: number, settings: SizingSettings) {
  return {...properties,efficiency:properties.wx/properties.area,...checkBending(moment,properties.wx,settings.allowable,settings.tolerance)};
}

export function eligibleProfiles(settings: SizingSettings, family: "channel" | "iBeam") {
  return catalog[settings[family]].filter(p=>family==="iBeam"||!settings.channelSeries||p.series===settings.channelSeries);
}

function selectRolled(moment: number, settings: SizingSettings, family: "channel" | "iBeam") {
  const all=eligibleProfiles(settings,family).map(profile=>({
    profile,kind:family,key:`${profile.standard}:${profile.number}`,...evaluated(profile,moment,settings)
  })).sort((a,b)=>a.area-b.area||a.wx-b.wx);
  const admissible=all.filter(p=>p.status!=="fail");
  const automatic=(settings.tolerance>0?admissible.filter(p=>p.inBand)
    .sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta)||a.area-b.area)[0]:undefined)??admissible[0];
  const requested=family==="channel"?settings.manualChannel:settings.manualIBeam;
  const selected=all.find(p=>p.profile.number===requested)??automatic;
  const rejected=all.filter(p=>p.status==="fail"&&(!automatic||p.area<automatic.area)).at(-1);
  return {automatic,selected,rejected};
}

// Elastic bending and section geometry, docs/beam-section-sizing.md. All inputs are SI.
export function sizeBeam(moment: number, settings: SizingSettings) {
  const {allowable,tolerance,ratio,step}=settings;
  if (![moment,allowable,tolerance,ratio,step,allowable*(1+tolerance/100)].every(Number.isFinite)
      || allowable<=0||ratio<=0||tolerance<0||step<0) throw new Error("Проверьте допускаемое напряжение, отношение h/b, шаг и процент допуска.");
  const required=Math.abs(moment)/allowable;
  if (!Number.isFinite(required)||(moment!==0&&required===0)) throw new Error("Требуемый Wₓ выходит за численный диапазон.");
  const solids = required===0?[]:(["circle","square","rectangle"] as const).map(kind=>{
    const k=kind==="rectangle"?ratio:1;
    const min=kind==="circle"?Math.cbrt(32*required/Math.PI):Math.cbrt(6*required)/Math.cbrt(k)**2;
    const b=step>0?Math.max(min,Math.ceil(min/step)*step):min;
    const h=k*b;
    const properties=kind==="circle"?{b,h,area:Math.PI*b**2/4,ix:Math.PI*b**4/64,wx:Math.PI*b**3/32}
      :{b,h,area:b*h,ix:b*h**3/12,wx:b*h**2/6};
    const result=evaluated(properties,moment,settings);
    if (![min,b,h,result.area,result.ix,result.wx,result.efficiency].every(v=>Number.isFinite(v)&&v>0)
      ||result.status!=="strict") throw new Error("Размеры или характеристики сплошного сечения выходят за численный диапазон.");
    return {kind,key:kind,min,minH:k*min,...result};
  });
  const channel=selectRolled(moment,settings,"channel"), iBeam=selectRolled(moment,settings,"iBeam");
  const sections=[...solids,...(settings.laboratoryOnly?[]:[channel.selected,iBeam.selected].filter(v=>v!==undefined))];
  // For zero bending any positive area passes. Strength does not specify a solid minimum.
  const best=required===0?undefined:sections.reduce<(typeof sections)[number]|undefined>(
    (current,row)=>row.status!=="fail"&&(!current||row.efficiency>current.efficiency)?row:current,undefined
  );
  return {required,solids,channel,iBeam,sections,best};
}

export type SizingResult = ReturnType<typeof sizeBeam>;
export type SizedSection = SizingResult["sections"][number];
export type RolledSelection = ReturnType<typeof selectRolled>;
export const profileLabel = (profile:RolledProfile) => `№ ${profile.number} · ГОСТ ${profile.standard}`;
