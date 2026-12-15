import {useLayoutEffect,useMemo,useRef,useState} from "react";
import {beamFrameProject} from "../beams/beamProject";
import type {Project} from "../model";
import {catalog} from "../beams/profileCatalog";
import {exportReportPdf} from "../editor/exportReportPdf";
import {useNumberFormat} from "../display/NumberFormat";
import {IBeamReport,ProfileProperties,SigmaOverstress} from "./IBeamReport";
import {sigmaTolerances,solveIBeam,type IBeamTransfer} from "./iBeamStress";
import "./iBeam.css";

const profiles=catalog["8239-72"];
const example={moment:"42.19",shear:"19.65",allowableSigma:"180",tauFactor:""};
const toSI=(value:string,scale:number)=>value.trim()===""?NaN:Number(value)*scale;

export function IBeamWorkspace({onClose,initialLoads,onLegacyExport}:{onClose:()=>void;initialLoads?:IBeamTransfer|undefined;onLegacyExport?:(project:Project)=>void}){
  const {n}=useNumberFormat();
  const [number,setNumber]=useState(initialLoads?.profile??"22");
  const [autoMoment,setAutoMoment]=useState(false);
  const [fields,setFields]=useState(initialLoads?{
    moment:String(initialLoads.moment/1e3),shear:String(initialLoads.shear/1e3),
    allowableSigma:String(initialLoads.allowableSigma/1e6),tauFactor:"",
  }:example);
  const [sigmaTolerance,setSigmaTolerance]=useState<typeof sigmaTolerances[number]>(0);
  const [manualTransfer,setTransfer]=useState(initialLoads);
  const transfer=autoMoment?undefined:manualTransfer;
  const [busy,setBusy]=useState(false),[pdfError,setPdfError]=useState("");
  const ref=useRef<HTMLDivElement>(null),generation=useRef(0);
  const profile=profiles.find(p=>p.number===number)??profiles.find(p=>p.number==="22")!;
  const tauFactor=fields.tauFactor.trim()?Number(fields.tauFactor.replace(",",".")):undefined;
  const invalidFactor=tauFactor!==undefined&&!(tauFactor>=0.5&&tauFactor<=0.6);
  const calculation=useMemo(()=>{
    try {
      return {result:solveIBeam(profile,{
        ...(tauFactor!==undefined&&!invalidFactor?{tauFactor}:{}),
        sigmaTolerance,moment:autoMoment?"auto":toSI(fields.moment,1e3),
        shear:toSI(fields.shear,1e3),allowableSigma:toSI(fields.allowableSigma,1e6),
      })};
    } catch (error) {
      return {error:error instanceof Error?error.message:"Не удалось выполнить расчёт."};
    }
  },[fields,profile,sigmaTolerance,tauFactor,invalidFactor,autoMoment]);
  useLayoutEffect(()=>{
    setBusy(false);setPdfError("");
    return ()=>{generation.current++;};
  },[calculation,transfer]);

  async function download(){
    if(!ref.current||busy||!calculation.result||invalidFactor)return;
    const token=generation.current;
    setBusy(true);setPdfError("");
    try {
      await exportReportPdf(ref.current,`Двутавр-${profile.number}.pdf`,()=>generation.current===token,true);
    } catch {
      if(generation.current===token)setPdfError("Не удалось скачать PDF. Повторите попытку.");
    } finally {
      if(generation.current===token)setBusy(false);
    }
  }
  function exportBeam(){
    if(!transfer?.beam||!calculation.result)return;
    try{
      const study={...transfer.beam,selected:`${profile.standard}:${profile.number}`,
        settings:{...transfer.beam.settings,allowable:calculation.result.loads.allowableSigma}};
      onLegacyExport?.(beamFrameProject(study,profile));
    }catch(error){setPdfError(error instanceof Error?error.message:"Не удалось подготовить балку к экспорту.");}
  }
  function field(key:"moment"|"shear"|"allowableSigma",label:string){
    return <label>{label}<input type="number" step="any" value={fields[key]} onChange={event=>{
      if(key==="moment"||key==="shear")setTransfer(undefined);
      setFields({...fields,[key]:event.target.value});
    }}/></label>;
  }
  return <section className="i-beam-workspace panel" aria-labelledby="i-beam-title">
    <div className="panel-title">
      <h1 id="i-beam-title">Двутавр</h1>
      <button type="button" onClick={onClose}>Вернуться в редактор</button>
    </div>
    <div className="i-beam-fields">
      <label>Номер двутавра<select value={profile.number} onChange={e=>setNumber(e.target.value)}>
        {profiles.map(p=><option key={p.number} value={p.number}>№ {p.number}</option>)}
      </select></label>
      <label>Задание момента M<select value={autoMoment?"auto":"manual"} onChange={event=>setAutoMoment(event.target.value==="auto")}>
        <option value="manual">Вручную</option>
        <option value="auto">Автоматически по [σ]</option>
      </select></label>
      {autoMoment?<label>Изгибающий момент M, кН·м
        <input readOnly value={calculation.result?n(calculation.result.loads.moment/1e3):"—"}/>
      </label>:field("moment","Изгибающий момент M, кН·м")}
      {field("shear","Поперечная сила Q, кН")}
      {field("allowableSigma","Допускаемое [σ], МПа")}
      <label>Допуск при подборе сечения<select value={sigmaTolerance} onChange={event=>{
        const choice=sigmaTolerances.find(value=>String(value)===event.target.value);
        if(choice!==undefined)setSigmaTolerance(choice);
      }}>
        {sigmaTolerances.map(value=><option key={value} value={value}>{value===0?"Без допуска":`+${value}%`}</option>)}
      </select></label>
    </div>
    {calculation.result&&<SigmaOverstress result={calculation.result}/>}
    <div className="i-beam-actions">
      <button type="button" onClick={()=>{setNumber("22");setFields(example);setAutoMoment(false);setSigmaTolerance(0);setTransfer(undefined);}}>Загрузить пример № 22</button>
      <button type="button" className="primary" disabled={!calculation.result||busy||invalidFactor} onClick={download}>{busy?"Создание PDF…":"Скачать PDF"}</button>
    </div>
    {onLegacyExport&&(transfer?.beam?
      <button type="button" disabled={!calculation.result} onClick={exportBeam}>Экспорт исходной балки с двутавром CN/LD/MD</button>:
      <p>{manualTransfer?.beam?"Для экспорта исходной балки CN/LD/MD вернитесь к ручному заданию M.":"Для CN/LD/MD передайте полную схему из раздела «Балки». Одних M и Q достаточно для проверки сечения."}</p>)}
    {pdfError&&<p role="alert">{pdfError}</p>}
    {calculation.result?<div ref={ref} className="i-beam-sheet">
      <IBeamReport result={calculation.result} transfer={transfer} invalidFactor={invalidFactor}
        factorInput={<label className="i-beam-screen-only">k
          <input aria-label="Коэффициент k для [τ] (0,5–0,6)" aria-invalid={invalidFactor}
            inputMode="decimal" placeholder="Авто" value={fields.tauFactor}
            onChange={event=>setFields({...fields,tauFactor:event.target.value})}/>
        </label>}/>
    </div>:
      <><ProfileProperties profile={profile}/><p role="alert">{calculation.error}</p></>}
  </section>;
}
