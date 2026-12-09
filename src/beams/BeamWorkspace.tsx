import {useLayoutEffect, useRef, useState, type ReactNode} from "react";
import {PrecisionSelect,useNumberFormat} from "../display/NumberFormat";
import {BeamGraphics} from "./BeamGraphics";
import {BeamFeatureDetails,NormalizedDetails} from "./NormalizedDetails";
import {Fraction} from "./rational";
import {mapBeam,solveNormalizedBeam,studyBeam,type NormalizedSuccess} from "./solveNormalizedBeam";
import {BeamMethodology} from "./BeamMethodology";
import {beamExamples,initialBeamBasis,initialBeamCoefficients,sizingExample} from "./examples";
import {beamOrdinate, solveBeam, type BeamInput, type BeamInterval, type BeamLoad} from "./solveBeam";
import {beamFeatures} from "./beamFeatures";
import {BeamSizingReport,SizingControls} from "./BeamSizing";
import {checkBending,defaultSizing,profileLabel,sectionNames,sizeBeam,type SizingResult} from "./sizeBeam";
import {substituteBeam,type BeamStudy} from "./beamStudy";
import {beamFrameProject} from "./beamProject";
import type {Project} from "../model";
import {downloadProject} from "../editor/projectActions";
import {exportReportPdf} from "../editor/exportReportPdf";
import reportCss from "./beamReport.css?raw";
import "./beamReport.css";
import "./beams.css";

const loadNames = {force:"Сила, кН", couple:"Пара, кН·м", uniform:"Равномерная, кН/м"};
const studyLoadNames = {force:"Коэффициент силы F/(qℓ)",couple:"Коэффициент пары M₀/(qℓ²)",uniform:"Коэффициент нагрузки p/q"};
const stringBeam=(input:BeamInput)=>mapBeam(input,String,String);

function substituteResult(exact:NormalizedSuccess,q:number,ell:number) {
  const force=q*1000*ell, moment=force*ell;
  const reactions=exact.reactions.map(r=>({
    x:r.x.number()*ell,kind:r.kind,value:r.value.number()*(r.kind==="force"?force:moment)
  }));
  const intervals=exact.intervals.map(i=>({
    x:i.x.number()*ell,end:i.end.number()*ell,q:i.q.number()*force,m:i.m.number()*moment,p:i.p.number()*q*1000
  }));
  const peak={x:exact.peak.x.number()*ell,m:exact.peak.m.number()*moment};
  const values=[peak.x,peak.m,...reactions.flatMap(r=>[r.x,r.value]),...intervals.flatMap(i=>[i.x,i.end,i.q,i.m,i.p])];
  if(values.some(v=>!Number.isFinite(v))||intervals.some(i=>i.end<=i.x))
    return {ok:false as const,message:"Значения выходят за численный диапазон."};
  return {ok:true as const,reactions,intervals,peak};
}

function numericBasis(q:number,l:number) {
  return Number.isFinite(q)&&q>0&&Number.isFinite(l)&&l>0&&Number.isFinite(q*1000*l*l)&&q*1000*l*l>0;
}

function NumberField({label,value,onChange,scale=1}: {
  label:string; value:number; onChange:(value:number)=>void; scale?:number;
}) {
  return <label>{label}<input type="number" step="any" value={Number.isFinite(value)?value/scale:""}
    onChange={event=>onChange(event.target.valueAsNumber*scale)}/></label>;
}

function Rows({title,button,add,children}: {title:string;button:string;add:()=>void;children:ReactNode}) {
  return <fieldset><legend>{title}</legend>{children}<button type="button" onClick={add}>{button}</button></fieldset>;
}

export function BeamWorkspace({active,onClose,saved,onOpenProject,onPrecision}: {
  active:boolean;onClose:()=>void;saved?:BeamStudy|undefined;onOpenProject?:(project:Project)=>void;onPrecision?:(places:number)=>void;
}) {
  const [example,setExample]=useState(0);
  const [methodologyLabel,setMethodologyLabel]=useState(saved?.label??"");
  const [input,setInput]=useState<BeamInput>(saved?.mode==="si"?saved.input:beamExamples[0]!.input);
  const [normalized,setNormalized]=useState(saved?.mode!=="si");
  const [draft,setDraft]=useState<BeamInput<string>>(saved?.mode==="exact"?saved.input:initialBeamCoefficients);
  const [q,setQ]=useState(saved?.mode==="exact"?saved.q:initialBeamBasis.q);
  const [ell,setEll]=useState(saved?.mode==="exact"?saved.ell:initialBeamBasis.ell);
  const [showSubstitution,setShowSubstitution]=useState(!!saved);
  const [compact,setCompact]=useState(false);
  const [exactSolution,setExactSolution]=useState<{key:string;result:ReturnType<typeof solveNormalizedBeam>}|undefined>(()=>saved?.mode==="exact"?{key:JSON.stringify(saved.input),result:solveNormalizedBeam(saved.input)}:undefined);
  const [basisError,setBasisError]=useState("");
  const [solution,setSolution]=useState<{inputKey:string; result:ReturnType<typeof solveBeam>}|undefined>(()=>saved?.mode==="si"?{inputKey:JSON.stringify(saved.input),result:solveBeam(saved.input)}:undefined);
  const [settings,setSettings]=useState(()=>saved?.settings??defaultSizing);
  const {allowable,tolerance}=settings;
  const [modulus,setModulus]=useState(NaN);
  const {n,places}=useNumberFormat();
  const report=useRef<HTMLElement>(null);
  const generation=useRef(0);
  const [pdfBusy,setPdfBusy]=useState(false);
  const [pdfError,setPdfError]=useState("");
  const inputKey=JSON.stringify(input);
  const exactKey=JSON.stringify(draft);
  const exactResult=exactSolution?.key===exactKey?exactSolution.result:undefined;
  const exact=normalized&&exactResult?.ok?exactResult:undefined;
  const hasBasis=numericBasis(q,ell);
  const substituted=exact&&hasBasis?substituteResult(exact,q,ell):undefined;
  const result=normalized?substituted:solution?.inputKey===inputKey?solution.result:undefined;
  const canExport=normalized?!!exact:!!result?.ok;
  const exactPlot=exact?mapBeam(exact.input,v=>v.number(),v=>v.number()):undefined;
  const plotInput=normalized?exactPlot:input;
  const plotIntervals=exact?exact.intervals.map(i=>({x:i.x.number(),end:i.end.number(),p:i.p.number(),q:i.q.number(),m:i.m.number()})):result?.ok?result.intervals:[];
  const plotReactions=exact?exact.reactions.map(r=>({x:r.x.number(),kind:r.kind,value:r.value.number()})):result?.ok?result.reactions:[];
  const plotValid=plotInput&&Number.isFinite(plotInput.length)&&plotInput.length>0&&plotIntervals.every(i=>
    [i.x,i.end,i.p,i.q,i.m,i.q*(i.end-i.x),i.p*(i.end-i.x)**2].every(Number.isFinite)&&i.end>i.x)&&
    plotReactions.every(r=>Number.isFinite(r.value));
  const peak=exact?{x:exact.peak.x.number(),m:exact.peak.m.number()}:result?.ok?result.peak:undefined;
  const features=peak&&plotValid?beamFeatures(plotIntervals,peak,exact):{zeros:[],boundaryZeros:[],zeroRanges:[],extrema:[],ranges:[],peaks:[]};
  const graphics=(view:"all"|"scheme"|"epures"="all")=>plotValid
    ?<BeamGraphics input={plotInput} intervals={plotIntervals} reactions={plotReactions} exact={exact} features={features} view={view}/>:null;
  const reportEpures=plotValid&&<section className="beam-report-graphics">
    <h2>{result?.ok?"Расчётная схема и эпюры Q и M":"Эпюры Q и M"}</h2>
    {graphics(result?.ok?"all":"epures")}
    <p>Положительные ординаты отложены выше оси.</p>
  </section>;
  const sizingContext=JSON.stringify([normalized,normalized?exactKey:inputKey,normalized?q:null,normalized?ell:null,settings]);
  const [applied,setApplied]=useState(()=>saved?{id:saved.selected,context:sizingContext}:undefined);
  const [choice,setChoice]=useState(saved?.selected??"");
  let sizing:SizingResult|undefined, sizingError="";
  if(result?.ok){
    try{sizing=sizeBeam(result.peak.m,settings);}
    catch(error){sizingError=error instanceof Error?error.message:"Ошибка подбора.";}
  }
  const suitable=sizing?.sections.filter(section=>section.status!=="fail")??[];
  const accepted=applied?.context===sizingContext?suitable.find(section=>section.key===applied.id):undefined;
  const picked=suitable.find(section=>section.key===choice)??sizing?.best??suitable[0];
  const sizingReport=sizing&&result?.ok?<BeamSizingReport result={sizing} settings={settings} moment={result.peak.m} applied={accepted}/>:null;

  function transferBeam(open:boolean){
    if(!accepted)return;
    const common={settings,selected:accepted.key,label:methodologyLabel};
    const study:BeamStudy=normalized?{...common,mode:"exact",input:draft,q,ell}:{...common,mode:"si",input};
    try{
      const project=beamFrameProject(study,accepted);
      if(open&&onOpenProject)onOpenProject(project);
      else downloadProject(project);
    }catch(error){setPdfError(error instanceof Error?error.message:"Не удалось перенести балку.");}
  }
  const conversion=useRef<{input:BeamInput; draft:BeamInput<string>; q:number; ell:number}|undefined>({input:beamExamples[0]!.input,draft:initialBeamCoefficients,...initialBeamBasis});

  function switchMode(next:boolean) {
    if(next===normalized)return;
    setBasisError("");
    if(next){
      if(conversion.current?.input===input){
        const saved=conversion.current;
        setDraft(saved.draft);setQ(saved.q);setEll(saved.ell);
      }else{
        const coefficients=stringBeam(mapBeam(input,v=>v,v=>v/1000));
        conversion.current={input,draft:coefficients,q:1,ell:1};
        setDraft(coefficients);setQ(1);setEll(1);
      }
    } else {
      const saved=conversion.current;
      if(saved?.draft===draft&&saved.q===q&&saved.ell===ell&&saved.input===input){
        setNormalized(false);
        return;
      }
      if(!hasBasis){
        setBasisError("Для перехода к численной модели задайте положительные q и ℓ.");
        return;
      }
      try {
        const nextInput=substituteBeam(mapBeam(draft,Fraction.parse,Fraction.parse),q,ell);
        if(!Number.isFinite(nextInput.length)||nextInput.loads.some(l=>!Number.isFinite(l.value))) throw new Error("Значения модели выходят за численный диапазон.");
        if(JSON.stringify(nextInput)!==inputKey){setInput(nextInput);setSolution(undefined);}
        conversion.current={input:JSON.stringify(nextInput)===inputKey?input:nextInput,draft,q,ell};
      } catch(error) {
        setBasisError(error instanceof Error?error.message:"Проверьте коэффициенты.");
        return;
      }
    }
    setNormalized(next);
  }

  useLayoutEffect(()=>{
    setPdfBusy(false);
    setPdfError("");
    return ()=>{generation.current++;};
  },[active,inputKey,exactKey,solution,exactSolution,normalized,q,ell,showSubstitution,methodologyLabel,settings,modulus,compact,accepted?.key,places]);

  async function downloadPdf() {
    if (!report.current||!canExport||pdfBusy) return;
    const version=generation.current;
    setPdfBusy(true);
    setPdfError("");
    try {
      await exportReportPdf(report.current,"RGR-beam.pdf",()=>generation.current===version);
    } catch {
      if (generation.current===version) setPdfError("Не удалось создать PDF. Повторите попытку или скачайте HTML.");
    } finally {
      if (generation.current===version) setPdfBusy(false);
    }
  }

  function downloadHtml() {
    if (!report.current||!canExport) return;
    const html=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Расчёт балки</title><style>${reportCss}</style></head><body>${report.current.outerHTML}</body></html>`;
    const url=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="RGR-beam.html";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),0);
  }

  if (!active) return null;

  return <section className="beam-workspace panel">
    <div className="panel-title"><h1>Балки</h1><button onClick={onClose}>Вернуться в редактор</button></div>
    <form className="beam-form" onSubmit={event=>{event.preventDefault();if(normalized)setExactSolution({key:exactKey,result:solveNormalizedBeam(draft)});else setSolution({inputKey,result:solveBeam(input)});}}>
      <div className="beam-row">
        <label>Режим расчёта<select value={normalized?"exact":"si"} onChange={e=>switchMode(e.target.value==="exact")}>
          <option value="exact">В долях qℓ</option><option value="si">Численный (СИ)</option>
        </select></label>
        {normalized&&<button type="button" onClick={()=>{
          setDraft(studyBeam);setQ(NaN);setEll(NaN);setExactSolution(undefined);setMethodologyLabel("");setBasisError("");setShowSubstitution(false);
        }}>Учебный пример с максимумом 209/128</button>}
      </div>
      <button type="button" onClick={()=>{
        setDraft(sizingExample);setQ(12);setEll(1.25);setNormalized(true);setExactSolution(undefined);
        setSettings(defaultSizing);setApplied(undefined);setChoice("");setShowSubstitution(false);
        setBasisError("");setMethodologyLabel("РГР · вариант № 12");
      }}>Загрузить вариант № 12 с подбором</button>
      {basisError&&<p role="alert">{basisError}</p>}
      <BeamMethodology onLoad={(next,label,study)=>{
        const coefficients=stringBeam(study.input);
        setInput(next);setSolution(undefined);setMethodologyLabel(label);
        setDraft(coefficients);setQ(study.q);setEll(study.length);setExactSolution(undefined);setShowSubstitution(false);
        conversion.current={input:next,draft:coefficients,q:study.q,ell:study.length};
      }}/>
      {methodologyLabel&&<p role="status">Загружено задание · {methodologyLabel}</p>}
      {!normalized&&<div className="beam-row">
        <label>Пример из Word<select value={example} onChange={event=>{
          const index=Number(event.target.value);
          setExample(index);setInput(beamExamples[index]!.input);setSolution(undefined);setMethodologyLabel("");
        }}>{beamExamples.map(({name},i)=><option key={name} value={i}>{name}</option>)}</select></label>
        <button type="button" onClick={()=>{setInput(beamExamples[example]!.input);setSolution(undefined);setMethodologyLabel("");}}>Восстановить пример</button>
      </div>}
      {normalized?<div className="beam-row">
        <NumberField label="q, кН/м (необязательно)" value={q} onChange={setQ}/>
        <NumberField label="ℓ, м (необязательно)" value={ell} onChange={setEll}/>
        <label className="inline-check"><input type="checkbox" checked={showSubstitution}
          onChange={event=>setShowSubstitution(event.target.checked)}/>Показать численную подстановку реакций и ординат</label>
      </div>:null}
      <p>Координата x отсчитывается слева. Силы вверх и пары против часовой стрелки положительны.</p>
      {normalized?<BeamFields input={draft} setInput={setDraft} Field={FractionField} coordinateUnit=" / ℓ"
        names={studyLoadNames} empty="0" midpoint={value=>{try{return Fraction.parse(value).div(new Fraction(2n)).toString();}catch{return "0";}}}/>
        :<BeamFields input={input} setInput={setInput} Field={NumberField} coordinateUnit=", м"
          names={loadNames} empty={0} midpoint={value=>value/2}/>}
      <button className="primary" type="submit">Рассчитать балку</button>
    </form>
    {!normalized&&!result?.ok&&graphics()}
    {((!normalized&&solution&&!result)||(normalized&&exactSolution&&!exactResult))&&<p role="status">Исходные данные изменились. Выполните расчёт повторно.</p>}
    {(normalized?exactResult:result)?.ok===false&&<p role="alert">{(normalized?exactResult:result)?.message}</p>}
    {canExport&&<section className="beam-results" aria-label="Результаты расчёта балки">
      <div className="beam-row">
        <button type="button" className="primary" disabled={pdfBusy} onClick={downloadPdf}>{pdfBusy?"Создание PDF…":"Скачать PDF"}</button>
        <button type="button" onClick={downloadHtml}>Скачать HTML</button>
        <label>Отчёт<select value={compact?"short":"full"} onChange={e=>setCompact(e.target.value==="short")}>
          <option value="full">Полный</option><option value="short">Краткий</option>
        </select></label>
        {onPrecision&&<PrecisionSelect value={places} onChange={onPrecision}/>}
      </div>
      {pdfError&&<p role="alert">{pdfError}</p>}
      {graphics()}
      {exact&&!plotValid&&<p role="alert">Коэффициенты выходят за численный диапазон построения схемы и эпюр.</p>}
      {exact&&<NormalizedDetails result={exact} features={features}/>}
      {exact&&!hasBasis&&<p>Для подбора сечений задайте положительные q и ℓ.</p>}
      {exact&&result?.ok===false&&<p role="alert">Численная подстановка: {result.message}</p>}
      {result?.ok&&<>
      {exact&&<><h2>Численная подстановка</h2><p>q = {n(q)} кН/м, ℓ = {n(ell)} м.
          {" "}|M|<sub>max</sub> = {exact.peak.m.abs().toString()} · {n(q)} · {n(ell)}² = {n(Math.abs(result.peak.m)/1000)} кН·м.</p></>}
      {(!exact||showSubstitution)&&<>
      <h2>Реакции опор</h2>
      <BeamReactions reactions={result.reactions}/>
      <BeamPeak peak={result.peak} range={features.ranges.length>0}/>
      <h2>Формулы и ординаты по участкам</h2>
      <p>s = x − x₀, м. Q(s) = Q₀ + p·s, M(s) = M₀ + Q₀·s + p·s²/2. Каждая строка даёт значения внутри участка со стороны его начала и конца.</p>
      <BeamOrdinates intervals={result.intervals}/>
      </>}
      <h2>Проверка прочности при изгибе</h2>
      <div className="beam-row">
        <NumberField label="Допускаемое напряжение, МПа" value={allowable} scale={1e6} onChange={value=>setSettings({...settings,allowable:value})}/>
        <NumberField label="Момент сопротивления W, см³ (необязательно)" value={modulus} onChange={setModulus}/>
      </div>
      <BeamStrength moment={Math.abs(result.peak.m)} allowable={allowable/1e6} modulus={modulus} tolerance={tolerance}/>
      </>}
      {!exact&&result?.ok&&<BeamFeatureDetails features={features} normalized={false}/>}
      {result?.ok&&<>
        <SizingControls settings={settings} onChange={setSettings}/>
        {sizingError&&<p role="alert">{sizingError}</p>}
        {sizingReport}
        {!!suitable.length&&<div className="beam-row">
          <label>Сечение к применению<select value={picked?.key??""} onChange={e=>setChoice(e.target.value)}>
            {suitable.map(section=><option key={section.key} value={section.key}>
              {sectionNames[section.kind]}{"profile" in section?` ${profileLabel(section.profile)}`:""}
            </option>)}
          </select></label>
          <button type="button" onClick={()=>picked&&setApplied({id:picked.key,context:sizingContext})}>Применить сечение к балке</button>
          {accepted&&<><button type="button" onClick={()=>transferBeam(false)}>Скачать проект балки</button>
            {onOpenProject&&<button type="button" onClick={()=>transferBeam(true)}>Открыть балку отдельным проектом в редакторе</button>}</>}
        </div>}
      </>}
    </section>}
    {canExport&&<div hidden>
      <article className="beam-report" ref={report}>
        <h1>Расчёт балки</h1>
        {methodologyLabel&&<p>{methodologyLabel}</p>}
        {exact?<NormalizedDetails result={exact} features={features} compact={compact} scheme={graphics("scheme")} epures={reportEpures}/>:null}
        {!exact&&result?.ok&&<>
        <h2>Исходные данные</h2>
        <p>Длина балки {n(input.length)} м. Координата x отсчитывается слева. Силы вверх и пары против часовой стрелки положительны.</p>
        <p>Опоры: {input.supports.map(s=>`${n(s.x)} м (${s.fixed?"заделка":"вертикальная"})`).join(", ")}.</p>
        {input.hinges.length>0&&<p>Внутренние шарниры: {input.hinges.map(x=>`${n(x)} м`).join(", ")}.</p>}
        {input.loads.length>0&&<ul>{input.loads.map((load,i)=><li key={i}>
          {loadNames[load.kind].split(",")[0]} {i+1}: {n(load.value/1000)} {loadNames[load.kind].split(", ")[1]} при x = {n(load.x)} м
          {load.kind==="uniform"&&` до x = ${n(load.end)} м`}.
        </li>)}</ul>}
        {graphics("scheme")}
        <h2>Реакции опор</h2>
        <p>ΣFᵧ = 0 и ΣM₀ = 0{input.hinges.length>0?", а также ΣM левой части относительно каждого внутреннего шарнира = 0":""}.</p>
        <BeamReactions reactions={result.reactions}/>
        {!compact&&<><h2>Формулы и ординаты по участкам</h2>
        <p>s = x − x₀, м. Q(s) = Q₀ + p·s, M(s) = M₀ + Q₀·s + p·s²/2. Ординаты приведены со стороны рассматриваемого участка.</p>
        <BeamOrdinates intervals={result.intervals}/></>}
        <BeamFeatureDetails features={features} normalized={false} part="roots"/>
        {reportEpures}
        <h2>Опасное сечение</h2>
        <BeamPeak peak={result.peak} range={features.ranges.length>0}/>
        <BeamFeatureDetails features={features} normalized={false} part="danger"/>
        </>}
        {exact&&!plotValid&&<p>Коэффициенты выходят за численный диапазон построения схемы и эпюр.</p>}
        {exact&&result?.ok&&<>
          <h2>Численная подстановка</h2>
          <p>q = {n(q)} кН/м, ℓ = {n(ell)} м.
            {" "}|M|<sub>max</sub> = ({exact.peak.m.abs().toString()}) · {n(q)} · ({n(ell)})² = {n(Math.abs(result.peak.m)/1000)} кН·м.</p>
          <BeamPeak peak={result.peak} range={features.ranges.length>0}/>
        </>}
        {exact&&hasBasis&&result?.ok===false&&<p>Численная подстановка: {result.message}</p>}
        {result?.ok&&<>
        <h2>Проверка прочности при изгибе</h2>
        <p>Допускаемое напряжение {n(allowable/1e6)} МПа, допуск {n(tolerance)} %
          {Number.isFinite(modulus)&&`, W = ${n(modulus)} см³`}.</p>
        <BeamStrength moment={Math.abs(result.peak.m)} allowable={allowable/1e6} modulus={modulus} tolerance={tolerance}/>
        </>}
        {sizing&&result?.ok&&<BeamSizingReport result={sizing} settings={settings} moment={result.peak.m} applied={accepted} compact={compact}/>}
      </article>
    </div>}
  </section>;
}

type BeamSuccess = Extract<ReturnType<typeof solveBeam>,{ok:true}>;

function BeamReactions({reactions}: {reactions:BeamSuccess["reactions"]}) {
  const {n}=useNumberFormat();
  return <ul>{reactions.map((reaction,i)=><li key={i}>
        x = {n(reaction.x)} м · {reaction.kind==="force"?"Rᵧ":"C"} = {n(reaction.value/1000)} {reaction.kind==="force"?"кН":"кН·м"}
      </li>)}</ul>;
}

function BeamPeak({peak,range=false}: {peak:BeamSuccess["peak"];range?:boolean}) {
  const {n}=useNumberFormat();
  return <p>Максимум |M| = {n(Math.abs(peak.m)/1000)} кН·м{!range&&<> при x = {n(peak.x)} м</>}
        (M = {n(peak.m/1000)} кН·м).</p>;
}

function BeamOrdinates({intervals}: {intervals:BeamInterval[]}) {
  const {n}=useNumberFormat();
  return <div className="beam-table"><table><thead><tr>{["x₀, м","Конец, м","p, кН/м","Q₀, кН","Q в конце, кН","M₀, кН·м","M в конце, кН·м"].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{intervals.map(interval=>{
          const end=beamOrdinate(interval,interval.end-interval.x);
          return <tr key={interval.x}>{[interval.x,interval.end,interval.p/1000,interval.q/1000,end.q/1000,interval.m/1000,end.m/1000].map((v,i)=><td key={i}>{n(v)}</td>)}</tr>;
        })}</tbody></table></div>;
}

function BeamStrength({moment,allowable,modulus,tolerance}: {moment:number;allowable:number;modulus:number;tolerance:number}) {
  const {n}=useNumberFormat();
  if (!(allowable>0&&tolerance>=0)||(!Number.isNaN(modulus)&&modulus<=0))
    return <p role="alert">Введите положительное напряжение и W, а также неотрицательный допуск.</p>;
  const required=moment/allowable;
  const check=modulus>0?checkBending(moment,modulus*1e-6,allowable*1e6,tolerance):undefined;
  const limit=allowable*(1+tolerance/100);
  if (![required,limit].every(Number.isFinite)||(check&&!Number.isFinite(check.stress)))
    return <p role="alert">Переполнение при проверке прочности.</p>;
  return <>
    <p>W по допускаемому напряжению без превышения ≥ {n(required)} см³.</p>
    {check&&<p>σ = {n(check.stress/1e6)} МПа · предел {n(limit)} МПа · <strong>{check.status!=="fail"?"Условие выполнено":"Условие не выполнено"}</strong></p>}
  </>;
}

function FractionField({label,value,onChange}: {label:string;value:string;onChange:(value:string)=>void}) {
  return <label>{label}<input type="text" value={value} onChange={e=>onChange(e.target.value)}
    onBlur={()=>{try {const reduced=Fraction.parse(value).toString();if(reduced!==value)onChange(reduced);}catch {/* Invalid input is reported on calculation. */}}}/></label>;
}

function BeamFields<T>({input,setInput,Field,coordinateUnit,names,empty,midpoint}: {
  input:BeamInput<T>;setInput:(input:BeamInput<T>)=>void;
  Field:(props:{label:string;value:T;onChange:(value:T)=>void;scale?:number})=>ReactNode;
  coordinateUnit:string;names:Record<BeamLoad["kind"],string>;empty:T;midpoint:(length:T)=>T;
}) {
  return <>
    <Field label={`Длина${coordinateUnit}`} value={input.length} onChange={length=>setInput({...input,length})}/>
      <div className="beam-inputs">
        <Rows title="Опоры" button="Добавить опору" add={()=>setInput({...input,supports:[...input.supports,{x:input.length,fixed:false}]})}>
          {input.supports.map((support,i)=><div className="beam-row" key={i}>
            <Field label={`x опоры ${i+1}${coordinateUnit}`} value={support.x}
              onChange={x=>setInput({...input,supports:input.supports.map((s,j)=>j===i?{...s,x}:s)})}/>
            <label>Тип опоры {i+1}<select value={String(support.fixed)}
              onChange={event=>setInput({...input,supports:input.supports.map((s,j)=>j===i?{...s,fixed:event.target.value==="true"}:s)})}>
              <option value="false">Вертикальная</option><option value="true">Заделка</option></select></label>
            <button type="button" aria-label={`Удалить опору ${i+1}`} onClick={()=>setInput({...input,supports:input.supports.filter((_,j)=>j!==i)})}>Удалить</button>
          </div>)}
        </Rows>
        <Rows title="Внутренние шарниры" button="Добавить шарнир" add={()=>setInput({...input,hinges:[...input.hinges,midpoint(input.length)]})}>
          {input.hinges.map((x,i)=><div className="beam-row" key={i}>
            <Field label={`x шарнира ${i+1}${coordinateUnit}`} value={x}
              onChange={value=>setInput({...input,hinges:input.hinges.map((h,j)=>j===i?value:h)})}/>
            <button type="button" aria-label={`Удалить шарнир ${i+1}`} onClick={()=>setInput({...input,hinges:input.hinges.filter((_,j)=>j!==i)})}>Удалить</button>
          </div>)}
        </Rows>
      </div>
      <Rows title="Нагрузки" button="Добавить нагрузку" add={()=>setInput({...input,loads:[...input.loads,{kind:"force",x:empty,value:empty}]})}>
        {input.loads.map((load,i)=>{
          const update=(next:BeamLoad<T>)=>setInput({...input,loads:input.loads.map((l,j)=>j===i?next:l)});
          return <div className="beam-row" key={i}>
            <label>Нагрузка {i+1}<select value={load.kind} onChange={event=>{
              const kind=event.target.value as BeamLoad["kind"];
              update(kind==="uniform"?{kind,x:load.x,end:input.length,value:empty}:{kind,x:load.x,value:empty});
            }}>{Object.entries(names).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
            <Field label={`x нагрузки ${i+1}${coordinateUnit}`} value={load.x} onChange={x=>update({...load,x})}/>
            {load.kind==="uniform"&&<Field label={`Конец нагрузки ${i+1}${coordinateUnit}`} value={load.end} onChange={end=>update({...load,end})}/>}
            <Field label={names[load.kind]} value={load.value} scale={1000} onChange={value=>update({...load,value})}/>
            <button type="button" aria-label={`Удалить нагрузку ${i+1}`} onClick={()=>setInput({...input,loads:input.loads.filter((_,j)=>j!==i)})}>Удалить</button>
          </div>;
        })}
      </Rows>
  </>;
}
