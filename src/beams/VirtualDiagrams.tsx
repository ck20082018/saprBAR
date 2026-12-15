import {useId,useState} from "react";
import {useNumberFormat} from "../display/NumberFormat";
import {BeamGraphics,beamView,Labels} from "./BeamGraphics";
import {Fraction,zero} from "./rational";
import {mapBeam,type NormalizedSuccess} from "./solveNormalizedBeam";
import type {MotionKind,VirtualWork,WorkFigure} from "./virtualWork";

export const diagramOptions = {
  real:"Грузовая эпюра",layers:"Составляющие эпюры",centers:"Центры тяжести",projections:"Линии проекций",
  numbers:"Номера фигур",ordinates:"Ординаты",hatch:"Штриховка",
};
export type DiagramOptions = Record<keyof typeof diagramOptions,boolean>;
export const defaultDiagrams:DiagramOptions={real:true,layers:true,centers:true,projections:true,numbers:true,ordinates:true,hatch:true};

type Polygon={id:string;start:Fraction;end:Fraction;real:WorkFigure["real"];layer?:number;figure?:WorkFigure};

function panels(solution:NormalizedSuccess):Polygon[] {
  return solution.intervals.map((i,j)=>({id:String(j),start:i.x,end:i.end,real:[i.m,i.q,i.p.div(new Fraction(2n))]}));
}

function endOrdinate({start,end,real:[a,b,c]}:Polygon) {
  const d=end.sub(start);
  return a.add(d.mul(b.add(d.mul(c))));
}

function numericShape({start,end,real}:Polygon) {
  const x0=start.number(),x1=end.number(),d=end.sub(start).number();
  const [a,b,c]=real.map(x=>x.number()) as [number,number,number];
  const value=(s:number)=>a+s*(b+c*s);
  const x=-b/(2*c),stationary=x>0&&x<d?value(x):0;
  return {x0,x1,d,a,b,c,value,h0:a,h1:value(d),control:a+b*d/2,stationary};
}
export function diagramFraction(v:Fraction,normalized:boolean,approximate:boolean,n:(v:number)=>string,scale=1) {
  return normalized&&!approximate&&v.denominator<=1000000n?v.toString().replace("-", "−"):n(v.number()/scale);
}
const styles=["","8 3","3 3","9 3 2 3","2 2","7 2 2 2 2 2"];

type Callout = {id:string;x:number;y:number;text:string};
const calloutPitch=18;
const calloutOffsets=[0,-24,24,-48,48,-72,72];

function placeCallouts(callouts:Callout[]) {
  const rows:{left:number;right:number}[][]=[];
  const labels=[...callouts].sort((a,b)=>a.x-b.x).map(point=>{
    const halfWidth=point.text.length*3.6+5;
    for(const [row,boxes] of rows.entries()){
      for(const offset of calloutOffsets){
        const x=Math.max(halfWidth,Math.min(beamView.width-halfWidth,point.x+offset));
        if(boxes.some(box=>x-halfWidth<box.right&&x+halfWidth>box.left))continue;
        boxes.push({left:x-halfWidth,right:x+halfWidth});
        return {...point,labelX:x,row};
      }
    }
    const labelX=Math.max(halfWidth,Math.min(beamView.width-halfWidth,point.x));
    const row=rows.length;
    rows.push([{left:labelX-halfWidth,right:labelX+halfWidth}]);
    return {...point,labelX,row};
  });
  return {labels,rowCount:rows.length};
}

function Diagram({work,options,figures,normalized,kind,unit,layers,selected,select,activeLayer}:{
  work:VirtualWork;options:DiagramOptions;figures:WorkFigure[];normalized:boolean;
  kind:MotionKind;unit:boolean;layers:boolean;selected:string;select:(id:string)=>void;activeLayer:number|null;
}) {
  const id=useId(),{n}=useNumberFormat();
  const {width,left,right}=beamView;
  const length=work.real.input.length.number();
  const plotHeight=210,amplitude=68;
  const source=unit?work.unit:work.real;
  const groups=panels(source);
  const subdivisions=layers?work.layers.flatMap(layer=>layer.figures.map(f=>({...f,layer:layer.id,figure:f}))):
    figures.map(f=>({...f,figure:f}));
  const parts:Polygon[]=unit?groups:[
    ...(options.real&&(layers||!figures.length)?groups:[]),
    ...(!layers&&options.real||layers&&options.layers?subdivisions:[]),
  ];
  const magnitudes=(unit?groups:[...groups,...parts]).map(r=>numericShape(r)).flatMap(r=>[r.h0,r.h1,r.stationary]);
  const max=Math.max(...magnitudes.map(Math.abs),Number.MIN_VALUE);
  const x=(v:number)=>left+(right-left)*v/length;
  const offsetY=(v:number)=>plotHeight/2-v/max*amplitude;
  const visibleFigures=unit|| (layers?options.layers:options.real)?figures:[];
  const centers=(options.projections||options.centers||(unit?options.ordinates:options.numbers))?visibleFigures.flatMap(f=>{
    if(!f.center||f.center.cmp(f.start)<0||f.center.cmp(f.end)>0)return [];
    const shape=numericShape(f),u=shape.d/2,g=Math.sqrt(3/5)*u;
    const shapeHeight=(5*shape.value(u-g)**2+8*shape.value(u)**2+5*shape.value(u+g)**2)*u/(18*f.area.number());
    const height=unit?f.ordinate?.number()??0:shapeHeight;
    return [{f,x:x(f.center.number()),y:offsetY(height)}];
  }):[];
  const itemValue=(value:Fraction,approximate=false)=>diagramFraction(value,normalized||unit,approximate,n,!normalized&&!unit?1000:1);
  const callouts=placeCallouts((unit?options.ordinates:options.numbers)?centers.map(({f,x,y})=>({
    id:f.id,x,y,text:unit?`${f.id} · ${itemValue(f.ordinate!,f.approximate)}`:f.id,
  })):[]);
  const band=callouts.rowCount?12+callouts.rowCount*calloutPitch:0;
  // Centroid labels stay opposite the direction of their dashed projections.
  const top=unit?0:band;
  const height=plotHeight+band,axis=top+plotHeight/2;
  const y=(v:number)=>top+offsetY(v);
  const labelY=(row:number)=>unit?plotHeight+20+row*calloutPitch:band-14-row*calloutPitch;
  const itemLabels=options.ordinates&&(unit||options.real)?groups.flatMap((r,i)=>{
    const ordinates=[{position:r.end,value:endOrdinate(r)}];
    const previous=groups[i-1];
    if(!previous||r.real[0].cmp(endOrdinate(previous))!==0)ordinates.push({position:r.start,value:r.real[0]});
    return ordinates.map(({position,value})=>({x:x(position.number()),y:y(value.number()),text:itemValue(value),below:value.cmp(zero)<0}));
  }):[];
  const unitLabel=kind==="vertical"?(normalized?"ℓ":"м"):"безразм.";
  const title=unit?`Единичная эпюра M̅, ${unitLabel}` : `Грузовая эпюра M, ${normalized?"qℓ²":"кН·м"}${layers?" и её составляющие":""}`;
  const paths=parts.map(part=>{
    const {x0,x1,h0,h1,control}=numericShape(part),a=x(x0),b=x(x1);
    const curve=`M${a} ${y(h0)}Q${(a+b)/2} ${y(control)} ${b} ${y(h1)}`;
    const area=`${curve}V${axis}H${a}Z`;
    return {part,curve,area,a,b,h0,h1};
  });
  return <figure className="motion-figure">
    <figcaption>{title}</figcaption>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
      <defs><pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M1 0V6" stroke="#777" strokeWidth=".55"/></pattern></defs>
      <path d={`M${left-12} ${axis}H${right+12}`} stroke="#333"/>
      <text x={right+15} y={axis+4}>{normalized?"x/ℓ":"x"}</text>
      {groups.slice(1).map(group=><path key={group.id} d={`M${x(group.start.number())} ${top}V${top+plotHeight}`} stroke="#aaa" strokeWidth=".75" strokeDasharray="3 5"/>)}
      {!unit&&!layers&&options.real&&figures.slice(1).map(f=><path key={f.id} d={`M${x(f.start.number())} ${axis-4}v8`} stroke="#444"/>)}
      {paths.map(({part,curve,area,a,b,h0,h1})=>{
        const key=part.figure?.id;
        return <g key={part.id} data-figure={key} onClick={key?()=>select(key):undefined}>
          {options.hatch&&part.layer===undefined&&<path d={area} fill={`url(#${id})`}/>}
          <path d={`${curve} M${a} ${y(h0)}V${axis} M${b} ${y(h1)}V${axis}`}
            fill="none" stroke={part.layer===undefined?"#111":"#555"} strokeWidth={part.layer===undefined?1.6:1.15}
            strokeDasharray={part.layer===undefined?undefined:styles[(part.layer-1)%styles.length]}/>
          {!unit&&!layers&&part.figure&&part.figure.area.cmp(zero)!==0&&b-a>30&&<g>
            <circle cx={(a+b)/2} cy={axis-14} r="7" stroke="#555" fill="white"/>
            <text x={(a+b)/2} y={axis-14} textAnchor="middle" dominantBaseline="central" fontSize="11">{part.figure.area.cmp(zero)>0?"+":"−"}</text>
          </g>}
          {key&&<path d={curve} stroke="transparent" strokeWidth="12" fill="none"><title>{key}</title></path>}
        </g>;
      })}
      <g pointerEvents="none" aria-hidden="true">
        {paths.filter(({part})=>activeLayer===null?part.figure?.id===selected:part.layer===activeLayer)
          .map(({part,area,curve})=><g key={part.id} data-motion-highlight={part.figure?.id}>
            <path d={area} fill="#326999" fillOpacity=".18"/>
            <path d={curve} fill="none" stroke="#326999" strokeWidth="2.7"/>
          </g>)}
      </g>
      {centers.map(({f,x,y})=>{
        const anchor=y+top;
        const showDot=unit?options.centers||options.ordinates:options.centers;
        return <g key={f.id} data-figure={f.id} onClick={()=>select(f.id)}>
          {options.projections&&<path d={`M${x} ${unit?0:anchor}V${unit?anchor:height}`} stroke={f.id===selected?"#326999":"#999"} strokeWidth={f.id===selected?1.5:.55} strokeDasharray="3 4"/>}
          {showDot&&<circle cx={x} cy={anchor} r={f.id===selected?3.5:1.75} fill={f.id===selected?"#326999":"#111"}><title>{f.id}</title></circle>}
        </g>;
      })}
      <Labels items={itemLabels} limit={top+plotHeight-5} minimum={top+13}/>
      <g fontSize="12">
        {callouts.labels.map(label=>{
          const baseline=labelY(label.row),edge=unit?baseline-12:baseline+4;
          const active=label.id===selected;
          return <path key={label.id} data-motion-leader={label.id}
            d={`M${label.x} ${top+label.y}L${label.labelX} ${edge}`} fill="none"
            stroke={active?"#326999":"#777"} strokeWidth={active?1.5:.6}/>;
        })}
        {callouts.labels.map(label=>{
          const baseline=labelY(label.row),w=label.text.length*7.2+6;
          return <g key={label.id} data-motion-callout={label.id} onClick={()=>select(label.id)}>
            <rect x={label.labelX-w/2} y={baseline-12} width={w} height="16" fill="white"/>
            <text x={label.labelX} y={baseline} textAnchor="middle" fill={label.id===selected?"#326999":"#111"}>{label.text}</text>
          </g>;
        })}
      </g>
    </svg>
  </figure>;
}

export function VirtualDiagrams({work,kind,normalized,options,layers,selected,select,staticReport}:{
  work:VirtualWork;kind:MotionKind;normalized:boolean;options:DiagramOptions;
  layers:boolean;selected:string;select:(id:string)=>void;staticReport:boolean;
}) {
  const [hoveredLayer,setHoveredLayer]=useState<number|null>(null);
  const [focusedLayer,setFocusedLayer]=useState<number|null>(null);
  const activeLayer=layers&&options.layers?hoveredLayer??focusedLayer:null;
  const figures=layers?work.layers.flatMap(l=>l.figures):work.division;
  const guides=options.projections&&(!layers||options.layers)?figures.flatMap(f=>
    f.center&&f.center.cmp(f.start)>=0&&f.center.cmp(f.end)<=0?[f.center.number()]:[]):[];
  const scheme=(s:NormalizedSuccess,unit:boolean)=><BeamGraphics input={mapBeam(s.input,v=>v.number(),v=>v.number())}
    view="scheme" {...(normalized?{exact:s}:{})} extraGuides={unit?guides:[]}
    reactions={s.reactions.map(r=>({...r,x:r.x.number(),value:r.value.number()}))}
    {...(unit?{unitSystem:kind}:{})} motion
    target={work.x.number()} caption={unit?"Единичная расчётная схема":"Исходная расчётная схема"}/>;
  const diagram=(unit:boolean)=><Diagram {...{work,kind,normalized,options,figures,layers,selected,select,unit,activeLayer}}/>;
  const legend=layers&&options.layers&&<p className="motion-layer-legend">{work.layers.map(layer=>{
      const active=layer.id===activeLayer;
      const label=<><svg viewBox="0 0 35 9" aria-hidden="true">
        <path d="M1 4.5H34" stroke="currentColor" strokeDasharray={styles[(layer.id-1)%styles.length]}/>
      </svg>ω{layer.id} · {layer.name}</>;
      return staticReport?<span key={layer.id}>{label}</span>:
        <button key={layer.id} type="button" className={active?"motion-layer-active":undefined}
          onMouseEnter={()=>setHoveredLayer(layer.id)} onMouseLeave={()=>setHoveredLayer(null)}
          onFocus={()=>setFocusedLayer(layer.id)} onBlur={()=>setFocusedLayer(null)}>{label}</button>;
    })}</p>;
  return <section className="motion-graphics">
    {scheme(work.real,false)}
    {diagram(false)}
    {!staticReport&&legend}
    {scheme(work.unit,true)}
    {diagram(true)}
    {staticReport&&legend}
  </section>;
}
