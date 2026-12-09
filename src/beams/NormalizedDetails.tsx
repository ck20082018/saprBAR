import type {ReactNode} from "react";
import {useNumberFormat} from "../display/NumberFormat";
import type {BeamFeatures,BeamPosition} from "./beamFeatures";
import {exactOrdinate,type NormalizedSuccess} from "./solveNormalizedBeam";
import {fractionLabel as f, zero, one, two, type Fraction} from "./rational";

export function supportName(index:number) {
  return index<26?String.fromCharCode(65+index):`A${index+1}`;
}
export function beamPointName(x:number,supports:number[],hinges:number[]) {
  return supportName([...new Set([...supports,...hinges])].sort((a,b)=>a-b).indexOf(x));
}
export function sectionName(index:number) {
  const values=[["X",10],["IX",9],["V",5],["IV",4],["I",1]] as const;
  let count=index+1;
  return values.map(([letter,value])=>{const repeats=Math.floor(count/value);count%=value;return letter.repeat(repeats);}).join("");
}
export function scaled(value:Fraction, unit:string, grouped=true) {
  if(unit==="ℓ"&&!value.zero){
    const numerator=value.numerator===1n?"":String(value.numerator);
    return `${numerator}ℓ${value.denominator===1n?"":`/${value.denominator}`}`;
  }
  return value.zero?"0":value.cmp(one)===0?unit:value.cmp(one.neg())===0?`−${unit}`:`${grouped&&value.denominator!==1n?`(${f(value)})`:f(value)}·${unit}`;
}
function expression(terms:readonly (readonly [Fraction,string])[]) {
  const parts=terms.filter(([v])=>!v.zero);
  return parts.map(([v,s],i)=>
    (v.cmp(zero)<0?(i?" − ":"−"):(i?" + ":""))+(s?scaled(v.abs(),s,false):f(v.abs()))
  ).join("")||"0";
}

export function NormalizedDetails({result:r,features,compact=false,scheme,epures}: {
  result:NormalizedSuccess;features:BeamFeatures;compact?:boolean;scheme?:ReactNode;epures?:ReactNode;
}) {
  const name=(x:Fraction)=>beamPointName(x.number(),r.input.supports.map(s=>s.x.number()),r.input.hinges.map(h=>h.number()));
  return <>
    <h2>Исходные данные в долях ℓ и q</h2>
    <p>L = {scaled(r.input.length,"ℓ")}. t = x/ℓ. Силы вверх и пары против часовой стрелки положительны.</p>
    <p>Опоры: {r.input.supports.map(s=>`${name(s.x)} при x = ${scaled(s.x,"ℓ")}${s.fixed?" (заделка)":""}`).join(", ")}.</p>
    {r.input.hinges.length>0&&<p>Шарниры: {r.input.hinges.map(x=>`${name(x)} при x = ${scaled(x,"ℓ")}`).join(", ")}.</p>}
    <ul>{r.input.loads.map((l,i)=><li key={i}>
      {l.kind==="force"?"F":l.kind==="couple"?"M₀":"p"} = {scaled(l.value,l.kind==="force"?"qℓ":l.kind==="couple"?"qℓ²":"q")} при x = {scaled(l.x,"ℓ")}
      {l.kind==="uniform"&&` до x = ${scaled(l.end,"ℓ")}`}.
    </li>)}</ul>
    {scheme}
    <h2>Равновесие и реакции</h2>
    {!compact&&r.equations.map((row,i)=><p key={i}>
      {i===0?"ΣFᵧ/(qℓ)":i===1?"ΣM₀/(qℓ²)":`ΣM слева от шарнира ${i-1}/(qℓ²)`} = {expression([
        ...row.coefficients.map((v,j)=>[v,`${r.reactions[j]!.kind==="force"?"R":"C"}${name(r.reactions[j]!.x)}*`] as const),
        [row.constant,""]
      ])} = 0
    </p>)}
    <ul>{r.reactions.map((v,i)=><li key={i}>{v.kind==="force"?"R":"C"}<sub>{name(v.x)}</sub> = {scaled(v.value,v.kind==="force"?"qℓ":"qℓ²")}</li>)}</ul>
    {!compact&&<>
    <h3>Проверка уравнений равновесия</h3>
    {r.equations.map((row,i)=><p key={i}>
      {i===0?"ΣFᵧ/(qℓ)":i===1?"ΣM₀/(qℓ²)":`ΣM слева от ${name(r.input.hinges[i-2]!)}/(qℓ²)`} =
      {" "}{row.coefficients.flatMap((v,j)=>v.zero?[]:[`(${f(v)})·(${f(r.reactions[j]!.value)})`]).join(" + ")}
      {row.constant.zero?"":` + (${f(row.constant)})`} = {f(row.coefficients.reduce((total,v,j)=>total.add(v.mul(r.reactions[j]!.value)),row.constant))}.
    </p>)}
    <h2>Формулы и односторонние ординаты</h2>
    {r.intervals.map((v,i)=><div key={String(v.x)} className="beam-exact-interval">
      <h3>{sectionName(i)} участок · {f(v.x)} ≤ t ≤ {f(v.end)}, s = {v.x.zero?"t":`t − ${f(v.x)}`}</h3>
      <p>Q(x) = ({expression([[v.q,""],[v.p,"s"]])})·qℓ</p>
      <p>M(x) = ({expression([[v.m,""],[v.q,"s"],[v.p.div(two),"s²"]])})·qℓ²</p>
    </div>)}
    <div className="beam-table"><table><thead><tr>{["Участок","x₀/ℓ","x₁/ℓ","p/q","Q₀/qℓ","Q₁/qℓ","M₀/qℓ²","M₁/qℓ²"].map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{r.intervals.map((v,i)=>{
        const end=exactOrdinate(v,v.end.sub(v.x));
        return <tr key={String(v.x)}><th>{sectionName(i)}</th>{[v.x,v.end,v.p,v.q,end.q,v.m,end.m].map((x,j)=><td key={j}>{f(x)}</td>)}</tr>;
      })}</tbody></table></div>
    </>}
    {!compact&&<>
      <h2>Нули момента и экстремумы</h2>
      <p>Внутренние нули: M₀ + Q₀·s + p·s²/2 = 0. При p = 0 и Q₀ ≠ 0 получаем s = −M₀/Q₀.
        При p ≠ 0 кандидаты на экстремум M определяются из Q₀ + p·s = 0, s = −Q₀/p.</p>
      {r.intervals.map(v=>{
        if(!v.p.zero||v.q.zero)return null;
        const s=v.m.neg().div(v.q),x=v.x.add(s);
        if(s.cmp(zero)<=0||x.cmp(v.end)>=0)return null;
        return <p key={String(x)}>M = 0 при x/ℓ = {f(v.x)} − ({f(v.m)})/({f(v.q)}) = {f(x)}.</p>;
      })}
    </>}
    <BeamFeatureDetails features={features} normalized part="roots"/>
    {epures}
    <section className="beam-report-peak">
    <h2>Опасное сечение</h2>
    {r.extrema.map(v=><p key={String(v.x)}>Q = 0 при x = {scaled(v.x,"ℓ")}. M = {scaled(v.m,"qℓ²")}.</p>)}
    <p>Максимум |M| = {scaled(r.peak.m.abs(),"qℓ²")}{!features.ranges.length&&<> при x = {scaled(r.peak.x,"ℓ")}</>} (M = {scaled(r.peak.m,"qℓ²")}).</p>
    <BeamFeatureDetails features={features} normalized part="danger"/>
    </section>
  </>;
}


export function BeamFeatureDetails({features,normalized,part}: {
  features:BeamFeatures;normalized:boolean;part?:"roots"|"danger";
}) {
  const {n}=useNumberFormat();
  const internalZeros=features.zeros.filter(p=>!features.boundaryZeros.includes(p));
  const position=(p:BeamPosition)=>p.exact?scaled(p.exact,"ℓ"):`${n(p.x)} ${normalized?"ℓ":"м"}`;
  return <>
    {part!=="danger"&&<>
    <p>Внутренние нули момента (M = 0){internalZeros.length?` · ${internalZeros.map(position).join(", ")}`:" отсутствуют"}.</p>
    {features.boundaryZeros.length>0&&<p>Нулевые концевые ординаты M · {features.boundaryZeros.map(position).join(", ")}.</p>}
    {features.zeroRanges.map(({start,end})=><p key={start.x}>M ≡ 0 на участке {position(start)} ≤ x ≤ {position(end)}.</p>)}
    <p>Кандидаты на экстремум внутри участков (Q = 0){features.extrema.length?` · ${features.extrema.map(position).join(", ")}`:" отсутствуют"}.
      При проверке максимума также учтены односторонние значения на границах.</p>
    </>}
    {part!=="roots"&&<>
    {features.ranges.map(({start,end})=><p key={start.x}><strong>Опасен весь участок</strong> {position(start)} ≤ x ≤ {position(end)}.
      На нём Q = 0 и момент постоянен по модулю.</p>)}
    {features.peaks.length>1&&<p>Опасные точки · {features.peaks.map(position).join(", ")}.</p>}
    </>}
  </>;
}
