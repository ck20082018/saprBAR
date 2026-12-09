import i72 from "./data/8239-72.json";
import i89 from "./data/8239-89.json";
import c72 from "./data/8240-72.json";
import c97 from "./data/8240-97.json";

export const channelStandards = ["8240-72", "8240-97"] as const;
export const iBeamStandards = ["8239-72", "8239-89"] as const;
export type ChannelStandard = typeof channelStandards[number];
export type IBeamStandard = typeof iBeamStandards[number];
export type ProfileStandard = ChannelStandard | IBeamStandard;
export type ProfileFamily = "channel" | "iBeam";

const references = {
  "8239-72": {family:"iBeam", scope:"Таблица 1, переиздание 1978 г.", source:"https://files.stroyinf.ru/Data2/1/4293795/4293795831.pdf#page=3", rows:i72},
  "8239-89": {family:"iBeam", scope:"Таблица 1", source:"https://files.stroyinf.ru/Data2/1/4294852/4294852738.htm", rows:i89},
  "8240-72": {family:"channel", scope:"Учебная выписка, швеллеры с уклоном полок, 22 профиля", source:"https://studfile.net/preview/2069293/", rows:c72},
  "8240-97": {family:"channel", scope:"Таблицы 1–5, серии У, П, Э, Л, С", source:"https://files.stroyinf.ru/Data2/1/4294847/4294847929.htm", rows:c97},
} as const;

export interface RolledProfile {
  number: string; standard: ProfileStandard; family: ProfileFamily; series: string | null;
  h: number; b: number; d: number; t: number; area: number; mass: number;
  ix: number; wx: number; radiusX: number; sx: number | null;
  iy: number; wy: number; radiusY: number; z0: number | null; source: string;
}

function readProfiles(standard: ProfileStandard): RolledProfile[] {
  const {family,rows,source} = references[standard];
  return rows.map(([designation,h,b,d,t,area,mass,ix,wx,radiusX,sx,iy,wy,radiusY,z0])=>({
    number:String(designation), standard, family, source,
    series:standard==="8240-97"?String(designation).match(/[УПЭЛС]/)?.[0]??null:null,
    h:Number(h)*.001,b:Number(b)*.001,d:Number(d)*.001,t:Number(t)*.001,
    area:Number(area)*1e-4,mass:Number(mass),ix:Number(ix)*1e-8,wx:Number(wx)*1e-6,
    radiusX:Number(radiusX)*.01,sx:sx==null?null:Number(sx)*1e-6,
    iy:Number(iy)*1e-8,wy:Number(wy)*1e-6,radiusY:Number(radiusY)*.01,z0:z0==null?null:Number(z0)*.01,
  }));
}
export const catalog = {
  "8239-72":readProfiles("8239-72"), "8239-89":readProfiles("8239-89"),
  "8240-72":readProfiles("8240-72"), "8240-97":readProfiles("8240-97"),
};
export const profileReference = (standard: ProfileStandard) => references[standard];

export function findProfile(key: string) {
  return Object.values(catalog).flat().find(p=>`${p.standard}:${p.number}`===key);
}
