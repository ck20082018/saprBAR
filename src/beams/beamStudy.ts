import {assertMotion,type BeamMotionSettings} from "./motionSettings";
import {Fraction} from "./rational";
import {mapBeam} from "./solveNormalizedBeam";
import type {BeamInput} from "./solveBeam";
import {channelStandards,iBeamStandards} from "./profileCatalog";
import type {SizingSettings} from "./sizeBeam";

export type BeamStudy = {settings:SizingSettings; selected:string; label:string; motion?:BeamMotionSettings} & (
  {mode:"exact";input:BeamInput<string>;q:number;ell:number} | {mode:"si";input:BeamInput}
);

export function substituteBeam(input:BeamInput<Fraction>,q:number,ell:number) {
  return mapBeam(input,v=>v.number()*ell,(v,kind)=>
    v.number()*(q*1000)*(kind==="uniform"?1:kind==="force"?ell:ell*ell)
  );
}

export function assertBeamStudy(value:unknown): asserts value is BeamStudy {
  const record=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
  const number=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
  const error=()=>new Error("beamStudy: некорректные данные балки или подбора.");
  if(!record(value)||!record(value.settings)||!record(value.input)||typeof value.selected!=="string"||
    typeof value.label!=="string"||!["exact","si"].includes(String(value.mode)))throw error();
  const {settings,input}=value;
  if(value.motion!==undefined)assertMotion(value.motion);
  if((settings.laboratoryOnly!==undefined&&typeof settings.laboratoryOnly!=="boolean")||
    !number(settings.allowable)||settings.allowable<=0||!number(settings.tolerance)||settings.tolerance<0||
    !number(settings.ratio)||settings.ratio<=0||!number(settings.step)||settings.step<0||
    !channelStandards.some(s=>s===settings.channel)||!iBeamStandards.some(s=>s===settings.iBeam)||
    typeof settings.manualChannel!=="string"||typeof settings.manualIBeam!=="string"||
    !["","У","П","Э","Л","С"].includes(String(settings.channelSeries)))throw error();
  if(value.mode==="exact"&&(!number(value.q)||value.q<=0||!number(value.ell)||value.ell<=0))throw error();
  const scalar=(v:unknown)=>{
    if(value.mode==="si")return number(v);
    if(typeof v!=="string")return false;
    try{Fraction.parse(v);return true;}catch{return false;}
  };
  if(!scalar(input.length)||!Array.isArray(input.supports)||!Array.isArray(input.hinges)||!Array.isArray(input.loads)||
    !input.supports.every(s=>record(s)&&scalar(s.x)&&typeof s.fixed==="boolean")||!input.hinges.every(scalar)||
    !input.loads.every(l=>record(l)&&scalar(l.x)&&scalar(l.value)&&
      (l.kind==="force"||l.kind==="couple"||l.kind==="uniform"&&scalar(l.end))))throw error();
}
