import {layouts} from "./catalog";
import type {Shaft} from "./solve";

const indices="₀₁₂₃₄₅₆";
export function SchemePicker({scheme,choose}:{scheme:number;choose:(id:number)=>void}){
  return <fieldset className="shaft-picker"><legend>Схемы из методички</legend>{layouts.map((layout,k)=>
    <button type="button" key={k} aria-pressed={scheme===k+1} onClick={()=>choose(k+1)}>
      Схема № {k+1}
      <svg viewBox="0 0 220 70" aria-hidden="true">
        <path d="M20 35H200" stroke="currentColor" strokeWidth="3"/>
        {layout.bearings.map(i=><path key={i} transform={`translate(${20+i*30} 35)`} d="M-5 -7h10v4H-5z M-5 3h10v4H-5z" fill="currentColor"/>)}
        {layout.nodes.map((i,j)=><g key={i} transform={`translate(${20+i*30} 35)`}><path d="M0 0l-7 10C-18 -1 -12 -15 0 -15l-4 -2m4 2 -4 2" fill="none" stroke="currentColor"/><text y="-19">M{indices[j+1]}</text></g>)}
        {layout.lengths.map((l,i)=><text key={i} x={35+i*30} y="61">ℓ{indices[l+1]}</text>)}
      </svg>
    </button>)}</fieldset>;
}

export function TopologyEditor({shaft:s,change}:{shaft:Shaft;change:(s:Shaft)=>void}){
  const count=s.lengths.length;
  function resize(add:boolean){
    if(add){change({...s,lengths:[...s.lengths,s.lengths[count-1]!],ratios:[...s.ratios,s.ratios[count-1]!],moments:[...s.moments,0]});return;}
    change({...s,lengths:s.lengths.slice(0,-1),ratios:s.ratios.slice(0,-1),moments:s.moments.slice(0,-1),
      bearings:s.bearings.filter(i=>i<count),unknown:Math.min(s.unknown,count-1)});
  }
  return <fieldset><legend>Редактор вала</legend>
    <div className="torsion-fields"><label>Закрепление<select value={s.fixed?"fixed":"free"} onChange={e=>{
      const fixed=e.target.value==="fixed";change({...s,fixed,unknown:fixed?-1:Math.floor(count/2),bearings:fixed?[]:[0,count]});
    }}><option value="free">Вал в подшипниках</option><option value="fixed">Две концевые заделки</option></select></label>
    {!s.fixed&&<label>Узел уравновешивающего момента<select id="torsion-unknown" value={s.unknown} onChange={e=>change({...s,unknown:Number(e.target.value)})}>{s.moments.map((_,i)=><option key={i} value={i}>{i+1}</option>)}</select></label>}
    <button type="button" onClick={()=>resize(true)}>Добавить участок справа</button>
    <button type="button" disabled={count===1} onClick={()=>resize(false)}>Удалить крайний правый участок</button></div>
    {!s.fixed&&<div className="shaft-bearings">Подшипники в узлах {s.moments.map((_,i)=><label key={i}><input type="checkbox" checked={s.bearings.includes(i)} onChange={e=>change({...s,bearings:e.target.checked?[...s.bearings,i]:s.bearings.filter(j=>j!==i)})}/>{i+1}</label>)}</div>}
  </fieldset>;
}
