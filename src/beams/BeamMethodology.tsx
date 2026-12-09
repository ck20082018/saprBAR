import {Fraction,fractionLabel} from "./rational";
import {useState} from "react";
import {beamFamilies, beamFromMethodology} from "./methodology";
import type {BeamInput} from "./solveBeam";

const decimal = new Intl.NumberFormat("ru-RU", {maximumFractionDigits: 2});
const multiple = (factor: number, term: string) => (factor === 1 ? "" : fractionLabel(Fraction.parse(String(factor)))) + term;

export function BeamMethodology({onLoad}: {onLoad:(input:BeamInput, label:string, study:{input:BeamInput;q:number;length:number})=>void}) {
  const [familyIndex,setFamily]=useState(0);
  const [scheme,setScheme]=useState(0);
  const [variant,setVariant]=useState(0);
  const family=beamFamilies[familyIndex]!;
  const rows=[
    {name:"q, кН/м", values:family.variants.map(([q])=>decimal.format(q))},
    {name:"ℓ, см", values:family.variants.map(([,length])=>decimal.format(length))},
    {name:"F", values:family.variants.map(([, ,factor])=>multiple(factor,"qℓ"))},
    {name:"m", values:family.variants.map(([, , ,factor])=>multiple(factor,"qℓ²"))}
  ];
  if (family.table===9) rows.push(
    {name:"a", values:family.variants.map(()=>"ℓ")},
    {name:"b", values:family.variants.map(([, , , ,b=1])=>multiple(b,"ℓ"))},
    {name:"c", values:family.variants.map(([, , , , ,c=1])=>multiple(c,"ℓ"))}
  );

  return <fieldset className="beam-methodology">
    <legend>Задания по методичке</legend>
    <div className="beam-row">
      <label>Тип балки<select value={familyIndex} onChange={event=>setFamily(Number(event.target.value))}>
        {beamFamilies.map(({name,table},index)=><option key={table} value={index}>{name}</option>)}
      </select></label>
      <label>Номер схемы<select value={scheme} onChange={event=>setScheme(Number(event.target.value))}>
        {family.schemes.map((_,index)=><option key={index} value={index}>{index+1}</option>)}
      </select></label>
      <label>Вариант<select value={variant} onChange={event=>setVariant(Number(event.target.value))}>
        {family.variants.map((_,index)=><option key={index} value={index}>{index+1}</option>)}
      </select></label>
      <button type="button" onClick={()=>onLoad(beamFromMethodology(familyIndex,scheme,variant),
        `${family.name} · схема № ${scheme+1} · вариант ${variant+1}`,{input:beamFromMethodology(familyIndex,scheme,variant,true),q:family.variants[variant]![0],length:family.variants[variant]![1]/100})}>Загрузить схему и вариант</button>
    </div>
    <div className="beam-table">
      <table>
        <caption>Таблица {family.table}. Исходные данные</caption>
        <thead><tr><th scope="col">Параметр</th>{family.variants.map((_,index)=>
          <th key={index} scope="col" className={index===variant?"beam-variant-selected":undefined}>Вариант {index+1}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.name}><th scope="row">{row.name}</th>
          {row.values.map((value,index)=><td key={index} className={index===variant?"beam-variant-selected":undefined}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </fieldset>;
}
