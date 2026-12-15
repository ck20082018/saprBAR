import {useState} from "react";
import {useNumberFormat} from "../display/NumberFormat";
import {Fraction,zero} from "./rational";
import type {BeamMotionSettings} from "./motionSettings";
import {motionSectionName} from "./MotionControls";
import type {MotionSizing} from "./motionSizing";
import {beamPointName} from "./NormalizedDetails";
import {diagramFraction,VirtualDiagrams,type DiagramOptions} from "./VirtualDiagrams";
import {stiffnessCheck,type VirtualWork,type WorkFigure} from "./virtualWork";

const fmt=(v:number)=>Number.isFinite(v)?v.toLocaleString("ru-RU",{maximumSignificantDigits:5}):"—";

function MathValue({value,normalized,approximate=false,scale=1}:{
  value:Fraction|null;normalized:boolean;approximate?:boolean;scale?:number;
}){
  if(value===null)return <>—</>;
  if(normalized&&!approximate&&value.denominator>1n&&value.denominator<=1000000n)return <span className="beam-fraction">
    <span>{String(value.numerator).replace("-","−")}</span><span>{String(value.denominator)}</span></span>;
  return <>{diagramFraction(value,normalized,approximate,fmt,scale)}</>;
}

function MotionTable({rows,normalized,settings,work,selected,select,compact,title,staticReport}:{
  rows:WorkFigure[];normalized:boolean;settings:BeamMotionSettings;work:VirtualWork;selected:string;
  select:(id:string)=>void;compact:boolean;title:string;staticReport:boolean;
}) {
  const vertical=settings.kind==="vertical",unit=vertical?"мм":"рад";
  const coord=normalized?"ℓ":"м",area=normalized?"qℓ³":"кН·м²",m=vertical?coord:"1";
  const factor=new Fraction(vertical?1000n:1n);
  const contributions=rows.map(r=>r.work.div(r.ei).mul(work.multiplier).mul(factor));
  const result=contributions.reduce((a,b)=>a.add(b),zero);
  return <>
    <div className="beam-table"><table className="motion-table">
      <caption>{title}</caption>
      <thead><tr>{["№","Тип","x₀…x₁, "+coord,"b, "+coord,"h₀ / h₁","ω, "+area,"xс, "+coord,"M̅с, "+m,
        `ω·M̅с, ${normalized?(vertical?"qℓ⁴":"qℓ³"):(vertical?"кН·м³":"кН·м²")}`,"EI, Н·м²","Вклад, "+unit].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r,i)=>{
        const number=(v:Fraction|null,scale=1)=><MathValue value={v} normalized={normalized} approximate={r.approximate} scale={scale}/>;
        return <tr key={r.id} className={selected===r.id?"motion-current":undefined} onMouseEnter={()=>select(r.id)} onMouseLeave={()=>select("")}
          onClick={()=>select(r.id)}>
          <th scope="row">{staticReport?r.id:<button type="button" className="motion-row-button" onFocus={()=>select(r.id)} onBlur={()=>select("")}>{r.id}</button>}</th>
          <td>{r.type}</td><td>{number(r.start)} … {number(r.end)}</td><td>{number(r.length)}</td>
          <td>{number(r.heights[0],1000)} / {number(r.heights[1],1000)}</td>
          <td>{number(r.area,1000)}</td><td>{number(r.center)}</td><td>{number(r.ordinate)}</td>
          <td>{number(r.work,1000)}</td><td>{fmt(r.ei.number())}</td><td>{fmt(contributions[i]!.number())}</td>
        </tr>;
      })}</tbody>
      <tfoot><tr><th colSpan={10} scope="row">Алгебраическая сумма, {unit}</th><td>{fmt(result.number())}</td></tr></tfoot>
    </table></div>
    {!compact&&rows.map(r=>{
      const scalar=(v:Fraction|null)=><MathValue value={v} normalized={normalized} approximate={r.approximate}/>;
      const [a,b,c]=r.real,[u,v]=r.unit;
      return <div key={r.id} className="motion-substitution">
        <p><strong>{r.id}</strong> · s = x − x₀, b = {scalar(r.length)}. M(s) = ({scalar(a)}) + ({scalar(b)})·s + ({scalar(c)})·s².</p>
        <p>ω = ({scalar(a)})·b + ({scalar(b)})·b²/2 + ({scalar(c)})·b³/3 = {scalar(r.area)}.</p>
        <p>S = ({scalar(a)})·b²/2 + ({scalar(b)})·b³/3 + ({scalar(c)})·b⁴/4 = {scalar(r.first)}.{" "}
          {r.center?<>xс = {scalar(r.start)} + {scalar(r.first)}/{scalar(r.area)} = {scalar(r.center)}.{" "}
          M̅с = ({scalar(u)}) + ({scalar(v)})·({scalar(r.center.sub(r.start))}) = {scalar(r.ordinate)}.</>:
          <>ω = 0, поэтому используется первый момент площади S.</>}</p>
        <p>{r.ordinate?<>ω·M̅с = ({scalar(r.area)})·({scalar(r.ordinate)})</>:<>M̅′·S = ({scalar(v)})·({scalar(r.first)})</>} = {scalar(r.work)}.</p>
      </div>;
    })}
  </>;
}

export function motionLimit(settings:BeamMotionSettings) {
  if(settings.kind==="rotation")return settings.angleLimit;
  if(settings.span===null)return null;
  if(!Number.isFinite(settings.span)||settings.span<=0||!Number.isFinite(settings.divisor)||settings.divisor<=0)
    throw new Error("Расчётная длина L и коэффициент n должны быть положительными.");
  return settings.span/settings.divisor;
}

export function VirtualWorkReport({work,settings,basis,frame,options,compact=false,recommendations,staticReport=false}:{
  work:VirtualWork;settings:BeamMotionSettings;basis?:{q:number;ell:number}|undefined;
  frame:{value?:number;message?:string};options:DiagramOptions;compact?:boolean;recommendations?:MotionSizing|undefined;staticReport?:boolean;
}){
  const [selected,select]=useState("");
  const {n}=useNumberFormat();
  const normalized=!!basis,vertical=settings.kind==="vertical",symbol=vertical?"V":"φ";
  const unit=vertical?"мм":"рад",scale=vertical?1000:1,limit=motionLimit(settings);
  const stiffness=limit===null?null:stiffnessCheck(work.displacement,limit);
  const direction=vertical?(settings.direction===-1?"вниз":"вверх"):(settings.direction===-1?"по часовой стрелке":"против часовой стрелки");
  const actualDirection=work.direct.zero?"нулевое":work.displacement>0?direction:
    vertical?(settings.direction===-1?"вверх":"вниз"):(settings.direction===-1?"против часовой стрелки":"по часовой стрелке");
  const coef=<MathValue value={work.totalWork} normalized={normalized}/>;
  const physical=(v:number)=>v===0?"0":Math.abs(v)<.001?fmt(v):n(v);
  const methods=[{title:"Способ 1. Разбиение грузовой эпюры",rows:work.division,value:work.byDivision,layers:false},
    {title:"Способ 2. Расслоение грузовой эпюры",rows:work.layers.flatMap(l=>l.figures),value:work.byLayers,layers:true}];
  const unitEquations=(cut:Fraction,global:boolean)=>{
    const loadSign=new Fraction(BigInt(settings.direction));
    const actions=[...work.unit.reactions,...work.unit.input.loads.flatMap(l=>l.kind==="uniform"?[]:[l])];
    const terms=actions.filter(a=>global||a.x.cmp(cut)<0||a.kind==="couple"&&a.x.cmp(cut)===0&&settings.side==="left");
    const moments=terms.map(a=>a.kind==="force"?a.value.mul(a.x.sub(cut)):a.value);
    const force=terms.filter(a=>a.kind==="force").map(a=>a.value);
    return <p>{global&&<>ΣFᵧ = {force.map(v=>`(${v})`).join(" + ")||"0"} = 0. </>}
      ΣM{global?"₀":` слева при x = ${cut}`} = {moments.map(v=>`(${v})`).join(" + ")||"0"} = 0.
      {global&&<> Единичное воздействие {String(loadSign)}.</>}</p>;
  };
  return <section className="virtual-work-report">
    <h2>Определение перемещения балки по правилу Верещагина</h2>
    <p>x = <MathValue value={work.x} normalized={normalized}/> {normalized?"ℓ":"м"}{basis&&` = ${n(work.x.number()*basis.ell)} м`}.
      {" "}{vertical?"Единичная сила":"Единичный момент"} направлен{vertical?"а":""} {direction}{work.hinge&&!vertical&&`, ${settings.side==="left"?"слева":"справа"} от шарнира`}.</p>
    {basis&&<p>q = {n(basis.q)} кН/м, ℓ = {n(basis.ell)} м. Длина балки {n(work.real.input.length.number()*basis.ell)} м.</p>}
    {!settings.zones.length?<p>E = {fmt(settings.elasticModulus/1e9)} ГПа. Iₓ = {fmt(settings.inertia/1e-8)} см⁴ = {fmt(settings.inertia)} м⁴.
      {" "}EI = {fmt(work.zones[0]!.ei.number())} Н·м².</p>:<ul>{settings.zones.map((zone,i)=><li key={i}>
        Участок до x = {zone.end} {normalized?"ℓ":"м"}. E = {fmt(zone.elasticModulus/1e9)} ГПа. Iₓ = {fmt(zone.inertia/1e-8)} см⁴.
        {" "}EI = {fmt(work.zones[i]!.ei.number())} Н·м².
      </li>)}</ul>}
    {work.restrained&&<p>Опора запрещает выбранное перемещение. Расчёт даёт ноль.</p>}
    <h3>Единичная система</h3>
    <p>{work.unit.reactions.map((r,i)=>{
      const x=r.x.number(),point=beamPointName(x,work.unit.input.supports.map(s=>s.x.number()),work.unit.input.hinges.map(s=>s.number()));
      const u=r.kind==="force"?(vertical?"":normalized?" ℓ⁻¹":" м⁻¹"):vertical?(normalized?" ℓ":" м"):"";
      return <span key={i}>{i>0&&", "}{r.kind==="force"?"R":"C"}{point} = <MathValue value={r.value} normalized={normalized}/>{u}</span>;
    })}.</p>
    {!compact&&<>{unitEquations(zero,true)}{work.unit.input.hinges.map(x=><div key={String(x)}>{unitEquations(x,false)}</div>)}
      <p>Для каждого интервала s = x − x₀. M̅(s) = M̅₀ + Q̅₀·s. Граничные значения указаны со стороны интервала.</p>
      <div className="beam-table"><table className="motion-table"><thead><tr>
        {["x₀","x₁","M̅₀","Q̅₀","M̅(x₁−)"].map(label=><th key={label}>{label}</th>)}
      </tr></thead><tbody>{work.unit.intervals.map(i=><tr key={String(i.x)}>
        {[i.x,i.end,i.m,i.q,i.m.add(i.q.mul(i.end.sub(i.x)))].map((v,j)=><td key={j}><MathValue value={v} normalized={normalized}/></td>)}
      </tr>)}</tbody></table></div>
    </>}
    {methods.filter(m=>m.value!==undefined).map(method=><div className="motion-method" key={method.title}>
      <h3>{method.title}</h3>
      <VirtualDiagrams {...{work,normalized,kind:settings.kind,options,layers:method.layers,selected,select,staticReport}}/>
      <div className="motion-calculation">
      <p>ω = ∫M(s) ds, S = ∫s·M(s) ds, xс = x₀ + S/ω, M̅с = M̅(xс). {symbol} = Σ(ω·M̅с/EI){normalized&&` · qℓ${vertical?"⁴":"³"}`}.</p>
      {method.layers&&<p>Сумма полиномов отдельных действий совпадает с M на каждом интервале, включая обе стороны разрывов.</p>}
      {!normalized&&!compact&&<p>В подстановках координаты даны в метрах, грузовые моменты — в Н·м. В таблице грузовые моменты и площади приведены с множителем кН.</p>}
      {method.rows.some(r=>r.approximate)&&<p>Десятичные координаты иррациональных корней показаны приближённо. Сумма проверена интегралом по исходному интервалу.</p>}
      <MotionTable rows={method.rows} {...{work,normalized,settings,selected,select,compact,staticReport}} title={method.layers?"Вклады составляющих":"Геометрические фигуры"}/>
      </div>
    </div>)}
    <div className="motion-summary"><h3>Итог и независимая проверка</h3>
    <p>{symbol} = Σ ∫ M(x)·M̅(x)/(EI) dx
      {normalized&&work.constant&&<> = {coef} · qℓ{vertical?"⁴":"³"} / (EI)</>}
      {basis&&work.constant&&<> = ({coef}) · {fmt(basis.q*1000)} · {fmt(basis.ell)}{vertical?"⁴":"³"} / {fmt(work.zones[0]!.ei.number())}</>}
      {" "} = {fmt(work.displacement)} {vertical?"м":"рад"}{vertical&&` = ${physical(work.displacement*1000)} мм`}.</p>
    <div className="beam-table"><table className="motion-table"><thead><tr>
      {["Метод","Символическая форма",`Результат, ${unit}`,`Абс. разность, ${unit}`,"Отн. разность"].map(h=><th key={h}>{h}</th>)}
    </tr></thead><tbody>{[
      ...methods.filter(m=>m.value!==undefined).map(m=>({name:m.layers?"Расслоение":"Разбиение",value:m.value!.number(),analytic:true})),
      {name:"Интеграл Мора",value:work.displacement,analytic:true},
      ...(frame.value===undefined?[]:[{name:"МКЭ",value:frame.value,analytic:false}]),
    ].map(row=>{
      const error=Math.abs(row.value-work.displacement),relative=Math.abs(work.displacement)>1e-10?error/Math.abs(work.displacement):null;
      return <tr key={row.name}><th scope="row">{row.name}</th>
        <td>{row.analytic?(normalized&&work.constant?<>{coef} · qℓ{vertical?"⁴":"³"}/EI</>:"Σ по участкам EI"):"—"}</td>
        <td>{physical(row.value*scale)}</td><td>{fmt(error*scale)}</td><td>{relative===null?"—":`${fmt(relative*100)} %`}</td></tr>;
    })}</tbody></table></div>
    {frame.message&&<p>Сравнение с МКЭ недоступно. {frame.message}</p>}
    {frame.value!==undefined&&Math.abs(frame.value-work.displacement)>Math.max(1e-10,Math.abs(work.displacement)*1e-6)&&
      <p role="alert">Расхождение с МКЭ превышает допуск в сечении x = {String(work.x)} {normalized?"ℓ":"м"}.</p>}
    <h3>Жёсткость в выбранной точке</h3>
    {stiffness?<><p>|{symbol}| = {physical(Math.abs(work.displacement)*scale)} {unit}. [{symbol}] = {vertical?`L/n = ${fmt(settings.span!)} м / ${fmt(settings.divisor)} = `:""}{fmt(stiffness.limit*scale)} {unit}.
      {" "}Использование {fmt(stiffness.usage*100)} %. {stiffness.reserve!==null&&`Коэффициент запаса ${fmt(stiffness.reserve)}.`}</p>
      <p><strong>{stiffness.passes?"Условие выполнено":"Условие не выполнено"} в выбранном сечении.</strong></p></>:<p>Допустимое значение для проверки не задано.</p>}
    <p><strong>Перемещение {actualDirection}{work.direct.zero?"":` · ${physical(Math.abs(work.displacement)*scale)} ${unit}`}.</strong></p>
    </div>
    {recommendations&&<SectionComparison comparison={recommendations} unit={unit} scale={scale}/>}
  </section>;
}

function SectionComparison({comparison,unit,scale}:{comparison:MotionSizing;unit:string;scale:number}){
  const table=(title:string,rows:MotionSizing["rows"])=><div className="beam-table"><table className="motion-table">
    <caption>{title}</caption><thead><tr>{["Сечение","A, см²","Wₓ, см³","Iₓ, см⁴","|σ|, МПа",`Перемещение, ${unit}`,"Прочность","Жёсткость"].map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(({section:s,value,rigidity})=><tr key={s.key}><th scope="row">{motionSectionName(s)}{"min" in s?` · ${fmt(s.b*1000)} × ${fmt(s.h*1000)} мм`:""}</th>
      <td>{fmt(s.area*1e4)}</td><td>{fmt(s.wx*1e6)}</td><td>{fmt(s.ix*1e8)}</td><td>{fmt(s.stress/1e6)}</td><td>{fmt(value*scale)}</td>
      <td>{s.status==="fail"?"Нет":"Да"}</td><td>{rigidity.passes?"Да":"Нет"}</td></tr>)}</tbody>
  </table></div>;
  return <><h3>Подбор по прочности и жёсткости</h3>{table("Подбор по прочности с проверкой перемещения",comparison.rows)}
    {comparison.alternatives.length>0&&table("Предлагаемые сечения",comparison.alternatives)}
    {!!comparison.missing.length&&<p>Для некоторых семейств в выбранном сортаменте подходящего профиля нет.</p>}</>;
}
