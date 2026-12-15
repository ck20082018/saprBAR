import {Fraction} from "./rational";
import type {NormalizedSuccess} from "./solveNormalizedBeam";
import type {BeamMotionSettings} from "./motionSettings";
import type {SizedSection} from "./sizeBeam";
import {profileLabel,sectionNames} from "./sizeBeam";
import type {StiffnessZone} from "./virtualWork";

export function motionSectionName(section:SizedSection) {
  return `${sectionNames[section.kind]}${"profile" in section?" "+profileLabel(section.profile):""}`;
}

function Field({label,value,scale=1,change}:{
  label:string;value:number|null;scale?:number;change:(v:number|null)=>void;
}) {
  return <label>{label}<input type="number" step="any" value={value===null||!Number.isFinite(value)?"":+(value/scale).toPrecision(15)}
    onChange={event=>change(Number.isFinite(event.target.valueAsNumber)?event.target.valueAsNumber*scale:null)}/></label>;
}

export function MotionControls({settings,onChange,real,sections,automatic,ell,onRun,ready}:{
  settings:BeamMotionSettings;onChange:(s:BeamMotionSettings)=>void;real:NormalizedSuccess;
  sections:SizedSection[];automatic?:SizedSection|undefined;ell?:number|undefined;
  onRun:()=>void;ready:boolean;
}) {
  const update=(patch:Partial<BeamMotionSettings>)=>onChange({...settings,...patch});
  let isHinge=false;
  try {const x=Fraction.parse(settings.x);isHinge=real.input.hinges.some(h=>h.cmp(x)===0);} catch { /* Report invalid input on calculation. */ }
  const picked=sections.find(s=>s.key===settings.sectionKey);
  const automaticIx=settings.sectionKey===""?automatic?.ix:picked?.ix;
  const manual=settings.sectionKey==="manual"||automaticIx===undefined;
  const stations=[...real.input.supports].sort((a,b)=>a.x.cmp(b.x));
  const spans=stations.slice(1).map((right,i)=>({name:`${stations[i]!.x} → ${right.x}`,length:right.x.sub(stations[i]!.x).number()*(ell??1)}));
  if(stations.length===1&&stations[0]!.fixed){
    const support=stations[0]!.x;
    if(!support.zero)spans.push({name:`0 → ${support}`,length:support.number()*(ell??1)});
    if(support.cmp(real.input.length)<0)spans.push({name:`${support} → ${real.input.length}`,length:real.input.length.sub(support).number()*(ell??1)});
  }
  const nextZone:StiffnessZone={end:real.input.length.toString(),elasticModulus:settings.elasticModulus,inertia:automaticIx??settings.inertia};
  const suffix=ell===undefined?", м":" / ℓ";
  return <section className="motion-controls">
    <h2>Определение перемещений методом Верещагина</h2>
    <p>Выберите точку на схеме выше или введите координату. Для единичной силы задайте направление перемещения, для единичного момента — направление поворота.</p>
    <div className="beam-row">
      <label>Искомая величина<select value={settings.kind} onChange={e=>update({kind:e.target.value==="rotation"?"rotation":"vertical"})}>
        <option value="vertical">Вертикальное перемещение</option><option value="rotation">Угол поворота</option>
      </select></label>
      <label>{`Координата сечения x${suffix}`}<input type="text" value={settings.x} onChange={e=>update({x:e.target.value})}/></label>
      <label>Направление<select value={settings.direction} onChange={e=>update({direction:e.target.value==="1"?1:-1})}>
        <option value="-1">{settings.kind==="vertical"?"Вниз":"По часовой стрелке"}</option>
        <option value="1">{settings.kind==="vertical"?"Вверх":"Против часовой стрелки"}</option>
      </select></label>
      {isHinge&&settings.kind==="rotation"&&<label>Сторона шарнира<select value={settings.side} onChange={e=>update({side:e.target.value==="right"?"right":"left"})}>
        <option value="left">Слева</option><option value="right">Справа</option>
      </select></label>}
      <label>Способ расчёта<select value={settings.method} onChange={e=>{
        const value=e.target.value;update({method:value==="division"||value==="layers"?value:"both"});
      }}>
        <option value="both">Оба способа</option><option value="division">Разбиение</option><option value="layers">Расслоение</option>
      </select></label>
    </div>
    <div className="beam-row">
      <Field label="Модуль E, ГПа" value={settings.elasticModulus} scale={1e9} change={v=>update({elasticModulus:v??0})}/>
      <label>Источник Iₓ<select value={settings.sectionKey} onChange={e=>update({sectionKey:e.target.value})}>
        <option value="">{automatic?`Из подбора · ${motionSectionName(automatic)}`:"Из подбора"}</option>
        <option value="manual">Ввести вручную</option>
        {settings.sectionKey&&!picked&&settings.sectionKey!=="manual"&&<option value={settings.sectionKey}>Сохранённое значение Iₓ</option>}
        {sections.map(s=><option key={s.key} value={s.key}>{motionSectionName(s)}</option>)}
      </select></label>
      {manual?<><Field label="Iₓ, см⁴" value={settings.inertia||null} scale={1e-8} change={v=>update({inertia:v??0})}/>
        <Field label="Iₓ, мм⁴" value={settings.inertia||null} scale={1e-12} change={v=>update({inertia:v??0})}/></>:
        <output>Iₓ = {+(automaticIx/1e-8).toPrecision(8)} см⁴</output>}
    </div>
    <fieldset><legend>Жёсткость по участкам</legend>
      {!settings.zones.length&&<p>Для всей балки используются E и Iₓ, заданные выше.</p>}
      {settings.zones.map((zone,i)=>{
        const patch=(data:Partial<StiffnessZone>)=>update({zones:settings.zones.map((z,j)=>i===j?{...z,...data}:z)});
        return <div className="beam-row" key={i}>
          <label>{`Конец участка EI № ${i+1}${suffix}`}<input type="text" value={zone.end} onChange={e=>patch({end:e.target.value})}/></label>
          <Field label={`E участка № ${i+1}, ГПа`} value={zone.elasticModulus||null} scale={1e9} change={v=>patch({elasticModulus:v??0})}/>
          <Field label={`Iₓ участка № ${i+1}, см⁴`} value={zone.inertia||null} scale={1e-8} change={v=>patch({inertia:v??0})}/>
          <button type="button" onClick={()=>update({zones:settings.zones.filter((_,j)=>i!==j)})} aria-label={`Удалить участок EI № ${i+1}`}>Удалить</button>
        </div>;
      })}
      <button type="button" onClick={()=>update({zones:[...settings.zones,nextZone]})}>Добавить участок EI</button>
    </fieldset>
    <fieldset><legend>Предел перемещения в выбранной точке</legend>
      {settings.kind==="vertical"?<div className="beam-row">
        {spans.length>0&&<label>Выбрать пролёт<select value="" onChange={e=>e.target.value!==""&&update({span:spans[Number(e.target.value)]!.length})}>
          <option value="">По опорам или заделке</option>{spans.map((s,i)=><option value={i} key={i}>{s.name} {ell===undefined?"м":"ℓ"} · {+s.length.toPrecision(8)} м</option>)}
        </select></label>}
        <Field label="Расчётная длина L, м" value={settings.span} change={v=>update({span:v})}/>
        <label>Коэффициент n<input type="number" list="beam-span-divisors" min="0" step="any" value={settings.divisor||""} onChange={e=>update({divisor:e.target.valueAsNumber||0})}/>
          <datalist id="beam-span-divisors">{[250,300,400,500,600,750,1000,1500].map(n=><option key={n} value={n}/>)}</datalist></label>
      </div>:<Field label="Допустимый угол, рад" value={settings.angleLimit} change={v=>update({angleLimit:v})}/>}
      <p>Расчётная длина и предел задаются для конкретного задания.</p>
    </fieldset>
    {!ready&&<p>Для численного расчёта укажите положительные q и ℓ.</p>}
    <button type="button" className="primary" onClick={onRun} disabled={!ready}>Рассчитать перемещение</button>
  </section>;
}
