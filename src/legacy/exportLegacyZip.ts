import {strToU8,zipSync} from "fflate";
import {encodeLegacy866,type LegacyTextFormat} from "./formattedLegacy";
import type {LegacyEditableSet} from "./templates";
import type {Project} from "../model";
import {exportLegacySI,type LegacyExportProperties} from "./exportLegacy";

/** Always generate afresh from the model, never archive previously edited/stale text buffers. */
export function exportLegacyZip(project:Project,basename?:string,density?:number,properties?:LegacyExportProperties,format:LegacyTextFormat="numeric") {
  const files=exportLegacySI(project,basename,density,properties,format);
  return {files,...archiveLegacyFiles(files,format)};
}

export function archiveLegacyFiles(files:LegacyEditableSet,format:LegacyTextFormat){
  const basename=files.CN.name.replace(/\.CN$/i,"");
  const entries=(["CN","LD","MD"] as const).map(kind=>{
    const f=files[kind];
    const name=f.name||`${basename}.${kind}`;
    if(!new RegExp(`^[A-Za-z0-9_]{1,8}\\.${kind}$`,"i").test(name)||
      name.slice(0,-3).toUpperCase()!==basename.toUpperCase())
      throw new Error("Укажите общее имя комплекта из 1–8 латинских букв, цифр или подчёркиваний и расширения CN, LD и MD.");
    const text=f.text.replace(/\r\n|\r|\n/g,"\r\n");
    return [name,format==="formatted"?encodeLegacy866(text):strToU8(text)] as const;
  });
  return {bytes:zipSync(Object.fromEntries(entries),{level:0}),name:basename+".zip"};
}
