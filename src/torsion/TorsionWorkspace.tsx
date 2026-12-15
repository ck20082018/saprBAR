import {LegacyImportDialog} from "../legacy/LegacyImportDialog";
import type {LegacyEditableSet} from "../legacy/templates";
import {useLayoutEffect,useRef,useState} from "react";
import {layouts,variants,tableShaft} from "./catalog";
import {solveTorsion,type Shaft,type TorsionResult} from "./solve";
import {exportReportPdf} from "../editor/exportReportPdf";
import {SchemePicker,TopologyEditor} from "./ShaftEditor";
import {TorsionReport,type TorsionReportAppearance} from "./TorsionReport";
import {exportShaftLegacy} from "./shaftLegacyProject";
import css from "./torsion.css?raw";
import "./torsion.css";

const format=new Intl.NumberFormat("ru",{maximumSignificantDigits:7});
const n=(x:number)=>format.format(x);
const headers=["Схема","M₁, кН·м","M₂, кН·м","M₄, кН·м","M₅, кН·м","ℓ₁, см","ℓ₂, см","ℓ₃, см","ℓ₄, см","σт, МПа","nт"];

function Field({id,label,value,scale=1,change}:{id?:string;label:string;value:number;scale?:number;change:(v:number)=>void}){
  return <label>{label}<input id={id} type="number" step="any" value={Number.isFinite(value)?value/scale:""} onChange={e=>change(e.target.valueAsNumber*scale)}/></label>;
}

function ShaftPreview({s}:{s:Shaft}){
  if([...s.lengths,...s.ratios].some(v=>!Number.isFinite(v)||v<=0))return <p>Для построения схемы введите положительные длины и отношения диаметров.</p>;
  let end=0;
  const seg=s.lengths.map(length=>{const start=end;end+=length;return {start,end};});
  const x=(v:number)=>50+620*v/end;
  const nodes=[0,...seg.map(v=>v.end)];
  const maxD=Math.max(...s.ratios);
  function editField(id:string){
    const input=document.getElementById(id);
    const details=input?.closest("details");
    if(details)details.open=true;
    input?.focus();
  }
  function target(id:string,label:string){
    return {role:"button",tabIndex:0,"aria-label":label,onClick:()=>editField(id),
      onKeyDown:(event:React.KeyboardEvent)=>{if(["Enter"," "].includes(event.key)){event.preventDefault();editField(id);}}};
  }
  return <>
    <svg viewBox="0 0 720 122" role="group" aria-label="Схема вала с моментами и опорами">
      {seg.map((v,i)=>{const h=12*s.ratios[i]!/maxD;return <g key={i} {...target("torsion-length-"+i,"Изменить участок "+(i+1))}><rect x={x(v.start)} y={58-h} width={x(v.end)-x(v.start)} height={2*h} fill="#eee" stroke="black"/>
        <text x={x((v.start+v.end)/2)} y="107">{n(s.lengths[i]!)} м</text></g>;})}
      {nodes.map((v,i)=>{
        const applied=s.moments[i]!;
        const wall=s.fixed&&(i===0||i===nodes.length-1);
        return <g key={i} transform={`translate(${x(v)} 0)`}>
          <g {...target(i===s.unknown?"torsion-unknown":"torsion-moment-"+i,"Изменить узел "+(i+1))}><circle cy="83" r="9" fill="#fff" stroke="currentColor"/><text y="87" fontSize="11">{i+1}</text></g>
          {!s.fixed&&i===s.unknown&&<text y="20">M = ?</text>}
          {wall&&<path d="M0 39V80 M0 40l-6 5 M0 49l-6 5 M0 58l-6 5 M0 67l-6 5" stroke="black"/>}
          {s.bearings.includes(i)&&<path d="M-9 42h18v5H-9z M-9 70h18v5H-9z" fill="#aaa" stroke="black"/>}
          {Number.isFinite(applied)&&applied!==0&&i!==s.unknown&&<g>
            <path d={applied>0?"M2 80C-19 84 -19 32 2 36m-5 -3 5 3 -5 2":"M2 36C-19 32 -19 84 2 80m-5 -2 5 2 -5 3"} fill="none" stroke="black"/>
            <text y="21">M = {n(applied/1000)}</text></g>}
        </g>;
      })}
    </svg>
    <p>Моменты на схеме в кН·м. Длины участков в метрах.</p>
  </>;
}

export function TorsionWorkspace({active,onClose}:{active:boolean;onClose:()=>void}){
  const [variant,setVariant]=useState(27),[scheme,setScheme]=useState(variants[26]![0]!);
  const [custom,setCustom]=useState(false);
  const [shaft,setShaft]=useState(()=>tableShaft(variants[26]!));
  const [appearance,setAppearance]=useState<TorsionReportAppearance>("standard");
  const [result,setResult]=useState<TorsionResult>(),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [legacyFiles,setLegacyFiles]=useState<LegacyEditableSet>();
  const ref=useRef<HTMLElement>(null),generation=useRef(0);
  useLayoutEffect(()=>{setBusy(false);return ()=>{generation.current++;};},[active,shaft,result,appearance]);
  function update(s:Shaft){setShaft(s);setResult(undefined);setError("");setCustom(true);}
  function load(v:number,id:number){setVariant(v);setScheme(id);update(tableShaft(variants[v-1]!,id));setCustom(id!==variants[v-1]![0]);}
  const title=custom?`Своя схема · на основе схемы № ${scheme}, вариант ${variant}`:
    `Таблица 5 · вариант ${variant} · схема № ${scheme}`;
  const filename=`Кручение-вариант-${variant}-схема-${scheme}${custom?"-редактор":""}${appearance==="alternative"?"-альтернативное":""}`;
  async function download(pdf:boolean){
    const el=ref.current;if(!el||busy)return;
    const token=generation.current;
    try{
      if(pdf){setBusy(true);await exportReportPdf(el,filename+".pdf",()=>generation.current===token);}
      else{
        const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><body>${el.outerHTML}</body></html>`;
        const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
        const link=document.createElement("a");link.href=url;link.download=filename+".html";link.click();setTimeout(()=>URL.revokeObjectURL(url),0);
      }
    }catch{if(generation.current===token)setError("Не удалось сохранить отчёт. Повторите попытку.");}
    finally{if(generation.current===token)setBusy(false);}
  }
  function exportLegacy(edit=false){
    if(!result)return;
    try{
      const archive=exportShaftLegacy(shaft,result,`TOR${variant}S${scheme}`);
      if(edit){setLegacyFiles(archive.files);setError("");return;}
      const url=URL.createObjectURL(new Blob([archive.bytes],{type:"application/zip"}));
      const link=document.createElement("a");link.href=url;link.download=archive.name;link.click();
      setTimeout(()=>URL.revokeObjectURL(url),0);
      setError("");
    }catch(err){
      setError(err instanceof Error?err.message:"Не удалось сохранить CN, LD и MD.");
    }
  }
  if(!active)return null;
  return <section className="panel torsion-work"><div className="panel-title"><h1>Кручение</h1><button onClick={onClose}>Вернуться в редактор</button></div>
    <form onSubmit={e=>{e.preventDefault();try{setResult(solveTorsion(shaft));setError("");}catch(err){setResult(undefined);setError(err instanceof Error?err.message:"Ошибка расчёта");}}}>
      <div className="torsion-fields"><label>Вариант<select value={variant} onChange={e=>{const v=Number(e.target.value);load(v,variants[v-1]![0]!);}}>{variants.map((_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label></div>
      <SchemePicker scheme={scheme} choose={id=>load(variant,id)}/>
      <small>Выбор схемы загружает исходные данные выбранного варианта. Нажмите на участок или номер узла на чертеже для редактирования.</small>
      <details><summary>Таблица 5 · 61 вариант</summary><div className="torsion-scroll"><table><thead><tr>{["№",...headers].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{variants.map((row,i)=><tr key={i} className={variant===i+1?"selected":""}><th>{i+1}</th>{row.map((v,j)=><td key={j}>{n(v)}</td>)}</tr>)}</tbody></table></div></details>
      <h2>{title}</h2><p>Положительный момент направлен по стрелке методички. {shaft.fixed?"Углы поворота в обеих заделках равны нулю.":"Подшипники свободно пропускают вращение. Уравновешивающий момент определяется из равновесия."}</p>
      <div className="shaft-preview"><ShaftPreview s={shaft}/></div>
      <TopologyEditor shaft={shaft} change={update}/>
      <div className="torsion-fields">{shaft.moments.map((v,i)=>i!==shaft.unknown&&
        <Field key={i} id={"torsion-moment-"+i} label={`Момент в узле ${i+1} при x = ${n(shaft.lengths.slice(0,i).reduce((a,b)=>a+b,0))} м, кН·м`} value={v} scale={1000} change={value=>update({...shaft,moments:shaft.moments.map((t,j)=>j===i?value:t)})}/>)}</div>
      <details><summary>Длины и отношения диаметров участков</summary><div className="torsion-fields">{shaft.lengths.map((v,i)=><div key={i}>
        <Field id={"torsion-length-"+i} label={`ℓ участка ${i+1}, см`} value={v} scale={.01} change={value=>update({...shaft,lengths:shaft.lengths.map((l,j)=>j===i?value:l)})}/>
        <Field label={`D${i+1}/d`} value={shaft.ratios[i]!} change={value=>update({...shaft,ratios:shaft.ratios.map((r,j)=>j===i?value:r)})}/></div>)}</div></details>
      <div className="torsion-fields">{([["yieldStress","Предел текучести σт, МПа",1e6],["safety","Запас nт",1],["shear","Модуль сдвига G, ГПа",1e9],["twistLimit","Допускаемый угол [θ], м⁻¹",1]] as const).map(([key,label,scale])=>
        <Field key={key} label={label} value={shaft[key]} scale={scale} change={value=>update({...shaft,[key]:value})}/>)}</div>
      <p>В таблице 5 значения G и [θ] не заданы. Начальные значения взяты из примеров и доступны для изменения.</p>
      <button className="primary">Рассчитать кручение</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {result&&<><div className="torsion-fields">
      <label>Оформление отчёта
        <select value={appearance} onChange={e=>setAppearance(e.target.value as TorsionReportAppearance)}>
          <option value="standard">Стандартное</option>
          <option value="alternative">Альтернативное</option>
        </select>
      </label>
      <button disabled={busy} onClick={()=>download(true)}>{busy?"Создание PDF…":"Скачать PDF"}</button>
      <button disabled={busy} onClick={()=>download(false)}>Скачать HTML</button>
      <button onClick={()=>exportLegacy()}>Скачать CN, LD и MD (ZIP)</button>
      <button onClick={()=>exportLegacy(true)}>Редактор CN, LD и MD</button>
    </div>
      <p>ZIP содержит эквивалентную осевую модель при итоговом диаметре. В настольном САПР‑БАР
        выберите СИ. Числа N в Н соответствуют Mк в Н·м, uₓ в м — φ в рад, а осевое
        напряжение в МПа — τ в МПа.</p>
      <TorsionReport reportRef={ref} shaft={shaft} result={result} title={title} appearance={appearance}
        namedNodes={custom ? undefined : layouts[scheme-1]!.nodes}/>
    </>}
    {legacyFiles&&<LegacyImportDialog initialFiles={legacyFiles} initialUnitSystem="SI" onClose={()=>setLegacyFiles(undefined)}/>}
  </section>;
}
