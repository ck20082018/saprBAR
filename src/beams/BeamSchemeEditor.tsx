import {useRef,useState} from "react";
import {BeamGraphics,type BeamEditTarget} from "./BeamGraphics";
import {mapBeam} from "./solveNormalizedBeam";
import type {BeamInput} from "./solveBeam";

const tools = {
  select:"Выбрать элемент", support:"Добавить опору", fixed:"Добавить заделку", hinge:"Добавить шарнир",
  force:"Добавить силу", couple:"Добавить момент", uniform:"Добавить распределённую нагрузку",
} as const;
type Tool = keyof typeof tools | "move";
const names = {support:"Опора",hinge:"Шарнир",load:"Нагрузка"} as const;

export function BeamSchemeEditor<T>({input,change,toNumber,fromNumber,shift,loadUnit,coefficients,onBlank,onRestore}:{
  input:BeamInput<T>;change:(input:BeamInput<T>)=>void;
  toNumber:(value:T)=>number;fromNumber:(value:number)=>T;shift:(start:T,end:T,newStart:T)=>T;
  loadUnit:T;coefficients?:BeamInput<string>;onBlank:()=>void;onRestore?:()=>void;
}){
  const [tool,setTool]=useState<Tool>("select");
  const [selection,setSelection]=useState<BeamEditTarget|null>(null);
  const [start,setStart]=useState<{value:T;position:number}|null>(null);
  const [message,setMessage]=useState("");
  const ref=useRef<HTMLFieldSetElement>(null);
  const numeric=mapBeam(input,toNumber,toNumber);
  const coordinates=[input.length,...input.supports.map(s=>s.x),...input.hinges,
    ...input.loads.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])];
  const selected=selection&&selection.index<(
    selection.kind==="support"?input.supports.length:selection.kind==="hinge"?input.hinges.length:input.loads.length
  )?selection:null;
  const lengthOK=Number.isFinite(numeric.length)&&numeric.length>0;
  const activeTool=tool==="move"&&!selected?"select":tool;
  function choose(next:Tool){
    setTool(next);setStart(null);setMessage("");
  }
  function commit(next:BeamInput<T>,target:BeamEditTarget|null){
    change(next);setSelection(target);choose("select");
  }
  function place(position:number){
    const value=coordinates.find(x=>toNumber(x)===position)??fromNumber(position);
    if(activeTool==="move"&&selected){
      const {kind,index}=selected;
      if(kind==="support")commit({...input,supports:input.supports.map((s,i)=>i===index?{...s,x:value}:s)},selected);
      if(kind==="hinge")commit({...input,hinges:input.hinges.map((x,i)=>i===index?value:x)},selected);
      if(kind==="load"){
        const load=input.loads[index]!;
        if(load.kind==="uniform"&&!(toNumber(load.end)>toNumber(load.x))){
          setMessage("Задайте корректные границы распределённой нагрузки в полях ниже.");return;
        }
        const next=load.kind==="uniform"?{...load,x:value,end:shift(load.x,load.end,value)}:{...load,x:value};
        if(next.kind==="uniform"&&!(toNumber(next.end)<=numeric.length)){
          setMessage("Распределённая нагрузка выходит за конец балки. Выберите более левую точку.");return;
        }
        commit({...input,loads:input.loads.map((l,i)=>i===index?next:l)},selected);
      }
    }else if(activeTool==="support"||activeTool==="fixed"){
      commit({...input,supports:[...input.supports,{x:value,fixed:activeTool==="fixed"}]},{kind:"support",index:input.supports.length});
    }else if(activeTool==="hinge"){
      commit({...input,hinges:[...input.hinges,value]},{kind:"hinge",index:input.hinges.length});
    }else if(activeTool==="force"||activeTool==="couple"){
      const kind=activeTool;
      commit({...input,loads:[...input.loads,{kind,x:value,value:kind==="force"?fromNumber(-toNumber(loadUnit)):loadUnit}]},
        {kind:"load",index:input.loads.length});
    }else if(activeTool==="uniform"){
      if(!start){setStart({value,position});return;}
      if(start.position===position){setMessage("Выберите другую границу нагрузки.");return;}
      const [x,end]=start.position<position?[start.value,value]:[value,start.value];
      commit({...input,loads:[...input.loads,{kind:"uniform",x,end,value:fromNumber(-toNumber(loadUnit))}]},
        {kind:"load",index:input.loads.length});
    }
  }
  function remove(){
    if(!selected)return;
    const {kind,index}=selected;
    const next=kind==="support"?{...input,supports:input.supports.filter((_,i)=>i!==index)}:
      kind==="hinge"?{...input,hinges:input.hinges.filter((_,i)=>i!==index)}:
      {...input,loads:input.loads.filter((_,i)=>i!==index)};
    commit(next,null);
  }
  const prompt=activeTool==="select"?"Выберите элемент на схеме или задайте параметры в полях ниже.":
    activeTool==="uniform"?(start?"Щёлкните на схеме вторую границу нагрузки.":"Щёлкните на схеме первую границу нагрузки."):
    activeTool==="move"?"Щёлкните на схеме, чтобы задать новое положение.":"Щёлкните на схеме в месте добавления элемента.";
  return <fieldset ref={ref} id="beam-scheme-editor" className="beam-scheme-editor">
    <legend>Редактор расчётной схемы</legend>
    <div className="beam-row">
      <label>Действие на схеме<select value={activeTool} onChange={event=>choose(event.target.value as Tool)}>
        {Object.entries(tools).map(([key,title])=><option key={key} value={key}>{title}</option>)}
        {selected&&<option value="move">Переместить выбранное</option>}
      </select></label>
      <button type="button" onClick={onBlank}>Создать балку с нуля</button>
      {onRestore&&<button type="button" onClick={onRestore}>Вернуть предыдущую схему</button>}
    </div>
    <p role="status">{lengthOK?prompt:"Введите положительную длину балки для построения схемы."}</p>
    {message&&<p role="alert">{message}</p>}
    {lengthOK&&<BeamGraphics input={numeric} view="scheme" coefficientInput={coefficients} target={start?.position}
      edit={{selected,...(activeTool==="select"?{select:setSelection}:{})}}
      {...(activeTool!=="select"?{onPick:place}:{})}/>}
    {selected&&<div className="beam-row">
      <strong>{names[selected.kind]} {selected.index+1}</strong>
      <button type="button" onClick={()=>ref.current?.closest("form")
        ?.querySelector<HTMLInputElement>(`[data-beam-field="${selected.kind}:${selected.index}"] input`)?.focus()}>Изменить параметры</button>
      <button type="button" onClick={()=>choose("move")}>Переместить</button>
      <button type="button" onClick={remove}>Удалить выбранное</button>
    </div>}
  </fieldset>;
}
