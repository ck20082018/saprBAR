import {useState,type ReactNode} from "react";
import {useNumberFormat} from "../display/NumberFormat";
import {catalog,channelStandards,iBeamStandards,profileReference,type RolledProfile} from "./profileCatalog";
import {eligibleProfiles,profileLabel,sectionNames,type SectionKind,type SizedSection,type SizingResult,type SizingSettings} from "./sizeBeam";

const statusNames={strict:"Прочность обеспечена",tolerance:"В пределах допуска",fail:"Прочность не обеспечена"};
const order:SectionKind[]=["circle","square","rectangle","channel","iBeam"];
const mm=1e3,cm=1e2,cm2=1e4,cm3=1e6,cm4=1e8;

function Ratio({top,bottom}:{top:ReactNode;bottom:ReactNode}){
  return <span className="beam-fraction"><span>{top}</span><span>{bottom}</span></span>;
}

function SectionIcon({section}:{section:SizedSection}){
  const scale=42/Math.max(section.h,section.b);
  const h=section.h*scale,b=section.b*scale,x=(60-b)/2,y=(52-h)/2;
  let outline:ReactNode;
  if("profile" in section){
    const t=section.profile.t*scale,d=section.profile.d*scale;
    const inset=section.kind==="channel"?0:(b-d)/2;
    outline=<><rect x={x} y={y} width={b} height={t}/><rect x={x+inset} y={y+t} width={d} height={h-2*t}/><rect x={x} y={y+h-t} width={b} height={t}/></>;
  }else if(section.kind==="circle"){
    outline=<circle cx="30" cy="26" r={b/2}/>;
  }else outline=<rect x={x} y={y} width={b} height={h}/>;
  return <svg className="beam-section-icon" viewBox="0 0 60 52" role="img" aria-label={sectionNames[section.kind]}>
    <g fill="none" stroke="#222" strokeWidth="1.25">{outline}</g>
    <path d="M2 26H58" stroke="#555" strokeWidth=".7" strokeDasharray="4 2"/>
    <text x="54" y="23" fontSize="8">x</text>
  </svg>;
}

export function ProfileTable({profiles}:{profiles:RolledProfile[]}){
  const {n}=useNumberFormat();
  const fields=["h, мм","b, мм","d, мм","t, мм","A, см²","кг/м","Iₓ, см⁴","Wₓ, см³","iₓ, см","Sₓ, см³","Iᵧ, см⁴","Wᵧ, см³","iᵧ, см","z₀, см"];
  return <div className="beam-table"><table>
    <thead><tr>{["Профиль","Серия",...fields].map(s=><th key={s}>{s}</th>)}</tr></thead>
    <tbody>{profiles.map(p=><tr key={p.number}><th scope="row">{p.number}</th><td>{p.series??"—"}</td>
      {[p.h*mm,p.b*mm,p.d*mm,p.t*mm,p.area*cm2,p.mass,p.ix*cm4,p.wx*cm3,p.radiusX*cm,p.sx===null?null:p.sx*cm3,
        p.iy*cm4,p.wy*cm3,p.radiusY*cm,p.z0===null?null:p.z0*cm].map((v,i)=><td key={i}>{v===null?"—":n(v)}</td>)}</tr>)}</tbody>
  </table></div>;
}

export function SizingControls({settings,onChange}:{settings:SizingSettings;onChange:(s:SizingSettings)=>void}){
  const [query,setQuery]=useState("");
  const [customTolerance,setCustomTolerance]=useState(false);
  const toleranceChoice=customTolerance||![0,5].includes(settings.tolerance)?"custom":String(settings.tolerance);
  const [table,setTable]=useState<"channel"|"iBeam">("channel");
  const found=eligibleProfiles(settings,table).filter(p=>
    p.number.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru").replace(/a/g,"а").replace(",","."))
  );
  const reference=profileReference(settings[table]);
  function numberField(key:"ratio"|"step"|"tolerance",label:string,scale=1){
    const value=settings[key]/scale;
    return <label>{label}<input type="number" step="any" value={Number.isFinite(value)?value:""}
      onChange={event=>onChange({...settings,[key]:event.target.valueAsNumber*scale})}/></label>;
  }
  return <div className="beam-sizing-controls">
    <div className="beam-row">
      <label>Сечения для подбора<select value={settings.laboratoryOnly?"lab":"all"}
        onChange={event=>onChange({...settings,laboratoryOnly:event.target.value==="lab"})}>
        <option value="all">Все сечения</option><option value="lab">Лабораторная · круг, квадрат, прямоугольник</option>
      </select></label>
      {numberField("ratio","Отношение h/b")}
      {numberField("step","Шаг округления вверх, мм (0 — без округления)",.001)}
      <label>Допуск по напряжению<select value={toleranceChoice} onChange={e=>{
        const option=e.target.value;
        setCustomTolerance(option==="custom");
        if(option!=="custom")onChange({...settings,tolerance:Number(option)});
      }}>
        <option value="0">0 % (без превышения)</option>
        <option value="5">±5 %</option>
        <option value="custom">Задать вручную</option>
      </select></label>
      {toleranceChoice==="custom"&&numberField("tolerance","Допуск ±, %")}
    </div>
    {!settings.laboratoryOnly&&<><div className="beam-row">
      <label>Сортамент швеллеров<select value={settings.channel} onChange={e=>onChange({...settings,
        channel:e.target.value as SizingSettings["channel"],channelSeries:"",manualChannel:""})}>
        {channelStandards.map(id=><option key={id} value={id}>ГОСТ {id}</option>)}
      </select></label>
      {settings.channel==="8240-97"&&<label>Серия швеллера<select value={settings.channelSeries}
        onChange={e=>onChange({...settings,channelSeries:e.target.value,manualChannel:""})}>
        <option value="">Все серии</option>
        {["У","П","Э","Л","С"].map(series=><option key={series}>{series}</option>)}
      </select></label>}
      <label>Сортамент двутавров<select value={settings.iBeam} onChange={e=>onChange({...settings,
        iBeam:e.target.value as SizingSettings["iBeam"],manualIBeam:""})}>
        {iBeamStandards.map(id=><option key={id} value={id}>ГОСТ {id}</option>)}
      </select></label>
      {(["channel","iBeam"] as const).map(family=>{
        const key=family==="channel"?"manualChannel":"manualIBeam";
        return <label key={family}>{family==="channel"?"Номер швеллера":"Номер двутавра"}<select value={settings[key]}
          onChange={e=>onChange({...settings,[key]:e.target.value})}>
          <option value="">Автоматически</option>
          {eligibleProfiles(settings,family).map(p=><option key={p.number} value={p.number}>{p.number}</option>)}
        </select></label>;
      })}
    </div>
    <details>
      <summary>Таблицы сортамента</summary>
      <div className="beam-row">
        <label>Семейство<select value={table} onChange={e=>setTable(e.target.value as typeof table)}>
          <option value="channel">Швеллеры</option><option value="iBeam">Двутавры</option>
        </select></label>
        <label>Поиск номера<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
      </div>
      <p>ГОСТ {settings[table]}. {reference.scope}. Позиций в каталоге {catalog[settings[table]].length}.</p>
      {found.length?<ProfileTable profiles={found}/>:<p>Профили с таким номером не найдены.</p>}
    </details></>}
  </div>;
}

export function BeamSizingReport({result:r,settings:s,moment,applied,compact=false}:{
  result:SizingResult;settings:SizingSettings;moment:number;applied: SizedSection|undefined;compact?:boolean;
}){
  const {n}=useNumberFormat();
  const describe=(section:SizedSection)=>"profile" in section?profileLabel(section.profile):
    section.kind==="circle"?`⌀ ${n(section.b*mm)} мм`:
    section.kind==="square"?`a = ${n(section.b*mm)} мм`:`${n(section.b*mm)} × ${n(section.h*mm)} мм`;
  const allowable=s.allowable/1e6;
  const [mantissa,exponent]=r.required.toExponential().split("e");
  const requiredSI=r.required>=1e-6&&r.required<1
    ?r.required.toFixed(12).replace(/0+$/,"").replace(".",",")
    :r.required===0?"0":<>{n(Number(mantissa))} · 10<sup>{Number(exponent)}</sup></>;
  const delta=(v:number)=>Math.abs(v)<=800*Number.EPSILON?"0":`${v>0?"+":""}${n(v)}`;
  const band=(v:SizedSection)=>s.tolerance>0&&v.status==="strict"
    ?v.inBand?" В пределах диапазона.":" Напряжение ниже диапазона.":"";

  const stressText=(v:SizedSection)=><>σ<sub>max</sub> = <Ratio top={<>|M|<sub>max</sub></>} bottom={<>W<sub>x</sub></>}/>
    {" = "}<Ratio top={<>{n(Math.abs(moment)/1000)} · 10³</>} bottom={<>{n(v.wx*cm3)} · 10⁻⁶</>}/>
    {" Па = "}{n(v.stress/1e6)} МПа. Δ = {delta(v.delta)} %. {statusNames[v.status]}.{band(v)}</>;
  return <section className="beam-sizing-report" aria-label="Результаты подбора сечений">
    <h2>Подбор сечений</h2>
    <p>Постоянное сечение. Проверка нормальных напряжений при плоском изгибе вокруг оси x–x.
      [σ] = {n(allowable)} МПа. {s.tolerance>0?<>Допуск δ = ±{n(s.tolerance)} %. Диапазон подбора
      {" "}{n(Math.max(0,allowable*(1-s.tolerance/100)))}–{n(allowable*(1+s.tolerance/100))} МПа.
      {" "}Δ = (σ/[σ] − 1) · 100 %. Напряжение ниже диапазона означает запас прочности.</>:<>Допуск δ = 0 %.</>}</p>
    <p>σ<sub>max</sub> = |M|<sub>max</sub>/W<sub>x</sub> ≤ [σ] ⇒ W<sub>x,тр</sub> = <Ratio top={<>|M|<sub>max</sub></>} bottom="[σ]"/>
      {" = "}<Ratio top={<>{n(Math.abs(moment)/1000)} · 10³ Н·м</>} bottom={<>{n(allowable)} · 10⁶ Па</>}/>
      {" = "}{requiredSI} м³ = <strong>{n(r.required*cm3)} см³</strong>.
      1 м³ = 10⁶ см³.</p>
    {!r.required&&<p>При |M|<sub>max</sub> = 0 изгиб не задаёт положительных минимальных размеров сплошных сечений.</p>}
    {!compact&&r.solids.map(v=><div className="beam-sizing-step" key={v.kind}>
      <h3>{sectionNames[v.kind]}</h3>
      {v.kind==="circle"?<p>Wₓ = πd³/32 ⇒ d = ∛(<Ratio top="32Wₓ,тр" bottom="π"/>) = ∛(<Ratio top={`32 · ${n(r.required*cm3)}`} bottom="π"/>) = {n(v.min*cm)} см.</p>
        :v.kind==="square"?<p>Wₓ = a³/6 ⇒ a = ∛(6Wₓ,тр) = ∛(6 · {n(r.required*cm3)}) = {n(v.min*cm)} см.</p>
        :<p>k = h/b = {n(s.ratio)}. Wₓ = bh²/6 = k²b³/6 ⇒ b = ∛(<Ratio top="6Wₓ,тр" bottom="k²"/>) =
          {" "}∛(<Ratio top={`6 · ${n(r.required*cm3)}`} bottom={`${n(s.ratio)}²`}/>) = {n(v.min*cm)} см.
          h = kb = {n(v.minH*cm)} см.</p>}
      <p>{s.step>0&&<>Шаг {n(s.step*mm)} мм. Принято {describe(v)}. </>}
        {v.kind==="circle"?`A = π · ${n(v.b*cm)}²/4, Iₓ = π · ${n(v.b*cm)}⁴/64.`:
          `A = ${n(v.b*cm)} · ${n(v.h*cm)}, Iₓ = ${n(v.b*cm)} · ${n(v.h*cm)}³/12.`}
        {" "}A = {n(v.area*cm2)} см², Iₓ = {n(v.ix*cm4)} см⁴, Wₓ = Iₓ/(h/2) = {n(v.wx*cm3)} см³.</p>
      <p>{stressText(v)}</p>
    </div>)}
    {!s.laboratoryOnly&&(["channel","iBeam"] as const).map(family=>{
      const {selected,automatic,rejected}=r[family];
      const reference=profileReference(s[family]);
      return <div className="beam-sizing-step" key={family}>
        <h3>{sectionNames[family]} · ГОСТ {s[family]}</h3>
        <p>{reference.scope}{family==="channel"&&s.channelSeries?`, серия ${s.channelSeries}`:""}.
          {" "}<a className="beam-source-link" href={reference.source}>Источник таблицы</a></p>
        <p>{automatic?<>{s.tolerance>0
          ?automatic.inBand?"Ближе всего к [σ] в заданном диапазоне":"За пределами диапазона подходит профиль с наименьшей площадью"
          :"Автоподбор по минимальной площади"} — {profileLabel(automatic.profile)}.</>:"В выбранном сортаменте нет подходящего профиля."}</p>
        {rejected&&<p>{automatic?"Ближайший по площади меньший профиль":"Наибольший по площади из отклонённых"} {profileLabel(rejected.profile)}.
          Wₓ = {n(rejected.wx*cm3)} см³, σ<sub>max</sub> = {n(rejected.stress/1e6)} МПа,
          Δ = {delta(rejected.delta)} % &gt; δ = {n(s.tolerance)} %.</p>}
        {selected&&<p>{selected!==automatic?"Ручной выбор":"Для сравнения принят"} {profileLabel(selected.profile)}.
          h × b = {n(selected.h*mm)} × {n(selected.b*mm)} мм, d = {n(selected.profile.d*mm)} мм, t = {n(selected.profile.t*mm)} мм.
          {" "}{!compact&&stressText(selected)}</p>}
      </div>;
    })}
    <h3>Сравнение сечений</h3>
    <div className="beam-table"><table className="beam-sizing-table"><thead><tr>
      {["№","Сечение","Размеры / профиль","Wₓ, см³","A, см²","Iₓ, см⁴","Wₓ/A, см","σ, МПа","Δ, %","Проверка"].map(s=><th key={s}>{s}</th>)}
    </tr></thead><tbody>{order.filter(kind=>!s.laboratoryOnly||kind!=="channel"&&kind!=="iBeam").map((kind,i)=>{
      const v=r.sections.find(section=>section.kind===kind);
      return <tr key={kind}>
        <td>{i+1}</td><th scope="row">{v&&<SectionIcon section={v}/>} {sectionNames[kind]}</th>
        {v?<><td>{describe(v)}</td>
          {[v.wx*cm3,v.area*cm2,v.ix*cm4,v.efficiency*cm,v.stress/1e6].map((value,j)=><td key={j}>{n(value)}</td>)}<td>{delta(v.delta)}</td>
          <td>{statusNames[v.status]}.{band(v)}</td></>:<td colSpan={8}>{kind==="channel"||kind==="iBeam"?"Подходящий профиль отсутствует":"Минимальный размер не определяется"}</td>}
      </tr>;
    })}</tbody></table></div>
    {r.best&&<p><strong>Оптимальное сечение по Wₓ/A</strong> — {sectionNames[r.best.kind].toLowerCase()} {describe(r.best)}.
      {" "}Среди рассмотренных допустимых сечений у него наибольшее Wₓ/A = {n(r.best.efficiency*cm)} см.
      {r.best.status==="tolerance"&&<> Допуск {n(s.tolerance)} % учтён при проверке.</>}</p>}
    {applied&&<p><strong>К балке применено</strong> {sectionNames[applied.kind].toLowerCase()} {describe(applied)}.
      {" "}{statusNames[applied.status]}.</p>}
  </section>;
}

export function RolledSectionInspector({profile,onClose,onLegacyExport}:{profile:RolledProfile;onClose:()=>void;onLegacyExport?:()=>void}){
  return <div className="modal-backdrop"><section className="panel legacy-dialog" role="dialog" aria-modal="true" aria-label="Табличное сечение">
    <div className="panel-title"><h2>{sectionNames[profile.family]} {profileLabel(profile)}</h2><button onClick={onClose}>Закрыть</button></div>
    <div className="legacy-body">
      <p>Свойства в редакторе взяты из сортамента. Ось x–x соответствует локальной z стержня.</p>
      <ProfileTable profiles={[profile]}/>
      {onLegacyExport&&<button type="button" onClick={onLegacyExport}>Экспорт модели CN/LD/MD</button>}
      <p><a className="beam-source-link" href={profile.source}>Источник таблицы</a></p>
    </div>
  </section></div>;
}
