import {Fraction} from "./rational";
import type {MotionOptions} from "./virtualWork";

export interface BeamMotionSettings extends MotionOptions {
  sectionKey:string;
  span:number|null;
  divisor:number;
  angleLimit:number|null;
}
export const defaultMotion:BeamMotionSettings={
  x:"",kind:"vertical",direction:-1,side:"left",method:"both",sectionKey:"",elasticModulus:200e9,inertia:0,
  zones:[],span:null,divisor:250,angleLimit:null,
};
export const demoMotion:BeamMotionSettings={
  ...defaultMotion,x:"9",sectionKey:"8240-72:20",inertia:1520e-8,span:7.5,divisor:1000,
};

export function assertMotion(value:unknown): asserts value is BeamMotionSettings {
  const positive=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)&&v>0;
  const record=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
  const position=(v:unknown)=>{
    if(typeof v!=="string")return false;
    try{return Number.isFinite(Fraction.parse(v).number());}catch{return false;}
  };
  if(!record(value)||!position(value.x)||!["vertical","rotation"].includes(String(value.kind))||
    !["left","right"].includes(String(value.side))||(value.direction!==-1&&value.direction!==1)||
    !["division","layers","both"].includes(String(value.method))||typeof value.sectionKey!=="string"||
    !positive(value.elasticModulus)||!positive(value.inertia)||!(value.span===null||positive(value.span))||
    !positive(value.divisor)||!(value.angleLimit===null||positive(value.angleLimit))||!Array.isArray(value.zones)||
    !value.zones.every(z=>record(z)&&position(z.end)&&positive(z.elasticModulus)&&positive(z.inertia)))
    throw new Error("beamStudy.motion: проверьте настройки расчёта перемещений.");
}
