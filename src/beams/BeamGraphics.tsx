import {type MouseEvent} from "react";
import {interiorZeros,type BeamFeatures,type BeamPosition} from "./beamFeatures";
import {useNumberFormat} from "../display/NumberFormat";
import {beamOrdinate, type BeamInput, type BeamInterval, type BeamLoad} from "./solveBeam";
import {exactOrdinate, type NormalizedSuccess} from "./solveNormalizedBeam";
import {Fraction, fractionLabel, zero} from "./rational";
import {sectionName, beamPointName, scaled} from "./NormalizedDetails";

export type BeamEditTarget = {kind:"support"|"hinge"|"load";index:number};

type Reaction={x:number;kind:"force"|"couple";value:number};
export const beamView = {width:880,left:72,right:808};
const {width,left,right}=beamView;
const axis=133;
const ascending=(a:number,b:number)=>a-b;
const unique=(v:number[])=>[...new Set(v)].sort(ascending);
const near=(a:number,b:number)=>Math.abs(a-b)<=1e-10*Math.max(Math.abs(a),Math.abs(b),Number.MIN_VALUE);

function arrow(x:number,from:number,to:number) {
  const back=to+Math.sign(from-to)*6;
  return `M${x} ${from}V${to}m-3 ${back-to}l3 ${to-back} 3 ${back-to}`;
}
function dimensionLine(start:number,end:number,y:number) {
  const tip=Math.min(4,(end-start)/4);
  return `M${start} ${y}H${end} M${start+tip} ${y-3}L${start} ${y}l${tip} 3
    M${end-tip} ${y-3}l${tip} 3 ${-tip} 3`;
}

// The methodology depicts a couple as two horizontal forces on a common vertical.
function momentPair(x:number,y:number,counterclockwise:boolean) {
  const top=y-51, bottom=y+48;
  const d=counterclockwise?-1:1;
  const upper=x+d*19, lower=x-d*19;
  return `M${upper} ${top}H${x}V${bottom}H${lower}
    M${upper-d*5} ${top-3}L${upper} ${top}l${-d*5} 3
    M${lower+d*5} ${bottom-3}L${lower} ${bottom}l${d*5} 3`;
}

// Place labels in available boxes, using a leader when a label leaves its anchor.
export function Labels({items,limit,minimum=13}: {items:{x:number;y:number;text:string;below?:boolean}[];limit:number;minimum?:number}) {
  const boxes:{x:number;y:number;w:number}[]=[];
  const placed=items.map(p=>{
    const w=Math.max(18,p.text.length*7+4);
    const dy=p.below?17:-10;
    const candidates=Array.from({length:18},(_,row)=>[0,1,-1,2,-2,3,-3].map(col=>[
      Math.max(w/2,Math.min(width-w/2,p.x+col*21)),
      Math.max(minimum,Math.min(limit,p.y+dy+(p.below?1:-1)*(row%2===0?row/2:-(row+1)/2)*15))
    ] as const)).flat();
    const [x,y]=candidates.find(([x,y])=>boxes.every(b=>Math.abs(y-b.y)>=14||Math.abs(x-b.x)>=(w+b.w)/2))??candidates[0]!;
    boxes.push({x,y,w});
    return {p,x,y,leader:Math.abs(p.x-x)>6||Math.abs(p.y+dy-y)>5};
  });
  return <g fontSize="12">
    {placed.map(({p,x,y,leader},i)=>leader&&<path key={i} d={`M${p.x} ${p.y}L${x} ${y+(y<p.y?3:-11)}`} stroke="#777" strokeWidth=".65" fill="none"/>)}
    {placed.map(({p,x,y},i)=><text key={i} x={x} y={y} textAnchor="middle" stroke="white" strokeWidth="3" paintOrder="stroke">{p.text}</text>)}
  </g>;
}

export function BeamGraphics({input,intervals=[],reactions=[],exact,features,view="all",caption="Расчётная схема",unitSystem,target,onPick,extraGuides=[],motion=false,coefficientInput,edit}: {
  input:BeamInput;intervals?:BeamInterval[];reactions?:Reaction[];exact?:NormalizedSuccess|undefined;features?:BeamFeatures|undefined;view?:"all"|"scheme"|"epures";
  caption?:string;unitSystem?:"vertical"|"rotation";target?:number|undefined;onPick?:(x:number)=>void;extraGuides?:number[];motion?:boolean;
  coefficientInput?:BeamInput<string>|undefined;
  edit?:{selected:BeamEditTarget|null;select?:(target:BeamEditTarget)=>void}|undefined;
}) {
  const {n}=useNumberFormat();
  const {length}=input;
  if(!Number.isFinite(length)||length<=0)return null;
  const inRange=(v:number)=>Number.isFinite(v)&&v>=0&&v<=length;
  const supports=input.supports.map((s,index)=>({...s,index})).filter(s=>inRange(s.x));
  const hinges=input.hinges.map((x,index)=>({x,index})).filter(h=>inRange(h.x));
  const pointName=(x:number)=>beamPointName(x,supports.map(s=>s.x),hinges.map(h=>h.x));
  const loads=input.loads.map((l,index)=>({...l,index}))
    .filter(l=>inRange(l.x)&&Number.isFinite(l.value)&&(l.kind!=="uniform"||inRange(l.end)&&l.end>l.x));
  const stations=unique([0,length,...supports.map(s=>s.x),...hinges.map(h=>h.x),...loads.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])]);
  const roots=intervals.flatMap(i=>{
    const s=-i.q/i.p;
    return s>0&&s<i.end-i.x?[i.x+s]:[];
  });
  const parse=(v:string|undefined)=>{
    try {return v===undefined?undefined:Fraction.parse(v);} catch {return undefined;}
  };
  const draftStations=coefficientInput?[zero, ...[coefficientInput.length,...coefficientInput.supports.map(s=>s.x),
    ...coefficientInput.hinges,...coefficientInput.loads.flatMap(l=>l.kind==="uniform"?[l.x,l.end]:[l.x])]
    .map(parse).filter(v=>v!==undefined)]:[];
  const exactStations=exact?[...exact.intervals.map(i=>i.x),exact.input.length]:draftStations;
  const coordinates=(v:number)=>left+(right-left)*(v/length);
  const markerX=(v:number)=>exactStations.find(f=>near(f.number(),v));
  const lengthText=(a:number,b:number)=>{
    const start=markerX(a),end=markerX(b);
    return start&&end?scaled(end.sub(start),"ℓ"):`${n(b-a)} м`;
  };
  const xText=(v:number)=>{
    const x=markerX(v);
    return x?scaled(x,"ℓ"):`${n(v)} м`;
  };
  const actionText=(l:BeamLoad|Reaction,index:number,reaction:boolean)=>{
    const value=reaction?exact?.reactions[index]?.value:exact?.input.loads[index]?.value??parse(coefficientInput?.loads[index]?.value);
    if(unitSystem)return reaction?`${value??n(l.value)}${unitSystem==="rotation"&&l.kind==="force"?(exact?" / ℓ":" м⁻¹"):""}`:"1";
    const unit=l.kind==="force"?"кН":l.kind==="couple"?"кН·м":"кН/м";
    return value?scaled(value,l.kind==="force"?"qℓ":l.kind==="couple"?"qℓ²":"q"):`${n(l.value/1000)} ${unit}`;
  };
  const peak=!motion&&exact&&exact.extrema.find(v=>v.x.cmp(exact.peak.x)===0);
  const peakX=peak?coordinates(peak.x.number()):undefined;
  const clearance=180, schemeHeight=peak?334:292;
  const dimensionY=268, sectionY=249;
  const railY=(value:number)=>clearance+(value>0?34:-34);
  const coupleX=(position:number,reaction:boolean)=>coordinates(position)-
    (reaction&&loads.some(l=>l.kind==="couple"&&l.x===position)?26:0);
  const drawings=[...loads.map(l=>({l,i:l.index,reaction:false})),...reactions.map((l,i)=>({l,i,reaction:true}))];
  const labels=drawings.filter(({l})=>l.value!==0).map(({l,i,reaction})=>{
    const name=reaction?`${l.kind==="couple"?"C":"R"}${pointName(l.x)}`:
      l.kind==="uniform"?`p${i+1}`:l.kind==="couple"?`M${i+1}`:`F${i+1}`;
    if(l.kind==="uniform"){
      const x=(coordinates(l.x)+coordinates(l.end))/2;
      return {x,y:railY(l.value),below:l.value>0,text:`${name} = ${actionText(l,i,reaction)}`};
    }
    const x=l.kind==="couple"?coupleX(l.x,reaction)+(l.value>0?-10:10):coordinates(l.x);
    return {x,y:l.kind==="couple"?clearance-51:reaction?74:108,text:`${name} = ${actionText(l,i,reaction)}`};
  });
  const guides=unique([...stations,...roots,...(features?.zeros.map(p=>p.x)??[]),...extraGuides]);
  const position=(p:BeamPosition)=>p.exact?scaled(p.exact,"ℓ"):`${n(p.x)} ${exact?"ℓ":"м"}`;
  const pick=(event:MouseEvent<SVGSVGElement>)=>{
    const transform=event.currentTarget.getScreenCTM();
    if(!onPick||!transform)return;
    const px=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse()).x;
    const snap=stations.find(s=>Math.abs(coordinates(s)-px)<8);
    onPick(snap??length*Math.max(0,Math.min(1,(px-left)/(right-left))));
  };
  function editing(kind:BeamEditTarget["kind"],index:number,label:string){
    const select=edit?.select;
    const active=edit?.selected?.kind===kind&&edit.selected.index===index;
    return {
      className:active?"beam-figure-selected":undefined,
      ...(select?{role:"button",tabIndex:0,"aria-label":label,
        onClick:()=>select({kind,index}),
        onKeyDown:(event:React.KeyboardEvent)=>{
          if(event.key==="Enter"||event.key===" "){event.preventDefault();select({kind,index});}
        }}:{}),
    };
  }
  return <div className="beam-graphics">
    {view!=="epures"&&<figure className="beam-figure"><figcaption>{caption}</figcaption>
      <svg viewBox={`0 0 ${width} ${schemeHeight}`} role={edit?"group":"img"} aria-label={edit?"Редактируемая схема балки":onPick?"Схема балки. Щёлкните для выбора точки перемещения":"Схема балки, опор, шарниров и нагрузок"}
        onClick={onPick?pick:undefined} className={onPick?"motion-pick":undefined}>
        <g stroke="#aaa" strokeWidth=".7" strokeDasharray="4 4">
          {guides.map((v,i)=><path data-projection={v} key={i} d={`M${coordinates(v)} ${extraGuides.includes(v)?0:clearance}V${schemeHeight}`}/>)}
        </g>
        <path d={`M${left} ${clearance}H${right}`} stroke="black" strokeWidth="3"/>
        {target!==undefined&&inRange(target)&&<g><path d={`M${coordinates(target)} 12V${clearance}`} stroke="#555" strokeDasharray="3 4"/><text x={coordinates(target)} y="13" textAnchor="middle">x</text></g>}
        {supports.map((s,i)=>{
          const x=coordinates(s.x);
          const roller=input.supports.some(v=>v.fixed)||input.supports.findIndex(v=>!v.fixed)!==s.index;
          return <g key={i} {...editing("support",s.index,`${s.fixed?"Заделка":"Опора"} ${s.index+1}`)} transform={`translate(${x} ${clearance})`} stroke="black" fill="white">
            {edit&&<rect x="-12" y="-19" width="31" height="44" fill="transparent" stroke="none"/>}
            {s.fixed?<path d="M0 -16V21 M0 -13l-8 6 M0 -4l-8 6 M0 5l-8 6 M0 14l-8 6"/>:<>
              <path d="M0 0l-9 14h18z"/>
              {roller&&<><circle cx="-5" cy="17" r="2.5"/><circle cx="5" cy="17" r="2.5"/></>}
              <path d={roller?"M-11 21h22":"M-11 16h22 m-20 0l-4 5 m10 -5l-4 5 m10 -5l-4 5 m10 -5l-4 5"}/>
            </>}
            <text x="12" y="16" stroke="none" fill="black">{pointName(s.x)}</text>
          </g>;
        })}
        {hinges.map(({x,index})=><g key={index} {...editing("hinge",index,`Шарнир ${index+1}`)}>
          {edit&&<circle cx={coordinates(x)} cy={clearance} r="10" fill="transparent"/>}
          <circle cx={coordinates(x)} cy={clearance} r="5" fill="white" stroke="black"/>
          {!supports.some(s=>s.x===x)&&<text x={coordinates(x)+8} y={clearance+16}>{pointName(x)}</text>}</g>)}
        {drawings.map(({l,i,reaction},j)=>{
          const x=coordinates(l.x);
          if(!l.value&&!edit)return null;
          const part=reaction?{}:editing("load",i,`${l.kind==="force"?"Сила":l.kind==="couple"?"Момент":"Распределённая нагрузка"} ${i+1}`);
          const draw=(d:string,attributes:{"data-load-kind"?:"couple"|"uniform";"data-direction":string;"data-reaction"?:string|undefined},strokeWidth:number)=>{
            const drawing=<path key={j} {...attributes} d={d} fill="none" stroke="black" strokeWidth={strokeWidth}>
              <title>{actionText(l,i,reaction)}</title></path>;
            return edit&&!reaction?<g key={j} {...part}>
              <path d={d} fill="none" stroke="transparent" strokeWidth="14"/>
              {drawing}
            </g>:drawing;
          };
          const upper=reaction?78:125;
          const lower=clearance-(reaction?29:3);
          if(!l.value)return <g key={j} {...part}>
            <circle cx={x} cy={clearance-28} r="13" fill="transparent"/>
            <text x={x} y={clearance-24} textAnchor="middle">{i+1}</text>
          </g>;
          if(l.kind==="couple")return draw(momentPair(coupleX(l.x,reaction),clearance,l.value>0),{
            "data-load-kind":"couple","data-direction":l.value>0?"counterclockwise":"clockwise",
          },1.5);
          if(l.kind==="uniform"){
            const end=coordinates(l.end), count=Math.max(1,Math.ceil((end-x)/23));
            const rail=railY(l.value);
            return draw(`M${x} ${rail}H${end}`+Array.from({length:count+1},(_,index)=>
              arrow(x+(end-x)*index/count,rail,clearance)
            ).join(""),{"data-load-kind":"uniform","data-direction":l.value>0?"up":"down"},1);
          }
          const at=x+(reaction?-4:0);
          return draw(l.value>0?arrow(at,lower,upper):arrow(at,upper,lower),{
            "data-reaction":reaction?pointName(l.x):undefined,"data-direction":l.value>0?"up":"down",
          },reaction?1.8:1.3);
        })}
        <Labels items={labels} limit={sectionY-9}/>
        <g stroke="#555" fill="none" strokeWidth=".8">
          {stations.map(v=><path key={v} d={`M${coordinates(v)} ${dimensionY-13}V${dimensionY+11}`}/>)}
          {stations.slice(0,-1).map((v,i)=>{
            const x=coordinates(v),end=coordinates(stations[i+1]!);
            return <path key={v} d={dimensionLine(x,end,dimensionY)}/>;
          })}
        </g>
        <Labels items={stations.slice(0,-1).map((v,i)=>({x:(coordinates(v)+coordinates(stations[i+1]!))/2,y:dimensionY,below:true,text:lengthText(v,stations[i+1]!)}))} limit={schemeHeight-4}/>
        {peak&&peakX!==undefined&&<g data-maximum-dimension>
          <path d={dimensionLine(left,peakX,309)+` M${left} 291V319 M${peakX} 291V319`}
            stroke="#555" strokeWidth=".8" fill="none"/>
          <text x={(left+peakX)/2} y="326" fontSize="12" textAnchor="middle">{scaled(peak.x,"ℓ")}</text>
        </g>}
        {intervals.map((v,i)=><text key={v.x} x={(coordinates(v.x)+coordinates(v.end))/2} y={sectionY} fontSize="12" textAnchor="middle">{sectionName(i)}</text>)}
      </svg>
    </figure>}
    {view!=="scheme"&&intervals.length>0&&(["q","m"] as const).map(field=><Diagram key={field} {...{intervals,field,length,coordinates,guides,exact,xText,features,position}}/>)}
  </div>;
}

function Diagram({intervals,field,length,coordinates,guides,exact,xText,features,position}: {
  intervals:BeamInterval[];field:"q"|"m";length:number;coordinates:(x:number)=>number;guides:number[];
  exact:NormalizedSuccess|undefined;xText:(v:number)=>string;features:BeamFeatures|undefined;position:(p:BeamPosition)=>string;
}){
  const {n}=useNumberFormat();
  const isQ=field==="q";
  const caption=isQ?(exact?"Q, в долях qℓ":"Q, кН"):(exact?"M, в долях qℓ²":"M, кН·м");
  const geometry=intervals.map((i,j)=>{
    const h=i.end-i.x,root=-i.q/i.p,e=exact?.intervals[j];
    const internal=root>0&&root<h;
    const zeros=interiorZeros(i,field);
    const points=unique([0,h,...zeros,...(internal?[root]:[])]);
    return {i,h,e,points,root,internal,zeros};
  });
  const max=geometry.reduce((largest,{i,points})=>Math.max(largest,...points.map(s=>Math.abs(beamOrdinate(i,s)[field]))),0);
  const ordinate=(v:number)=>axis-(max?v/max*80:0);
  const pointValue=(g:typeof geometry[number],s:number)=>{
    const {i,h,e,root,internal,zeros}=g;
    if(e){
      const local=s===0?zero:s===h?e.end.sub(e.x):internal&&s===root?e.q.neg().div(e.p):undefined;
      if(local){const value=exactOrdinate(e,local)[field];return {value:value.number(),text:fractionLabel(value)};}
    }
    const v=beamOrdinate(i,s)[field];
    const value=zeros.some(r=>near(s,r))||Math.abs(v)<max*1e-12?0:v;
    return {value,text:exact?"0":n(value/1000)};
  };
  const curves:string[]=[], jumps:string[]=[], hatch:string[]=[];
  const labels:{x:number;y:number;text:string;below?:boolean}[]=[];
  const regions:{start:number;end:number;sign:number;value:(x:number)=>number}[]=[];
  let previous=0;
  for(const g of geometry){
    const {i,h,points}=g;
    const a=coordinates(i.x), b=coordinates(i.end);
    const start=pointValue(g,0).value;
    if(!near(previous,start))jumps.push(`M${a} ${ordinate(previous)}V${ordinate(start)}`);
    const end=pointValue(g,h).value;
    previous=end;
    const control=isQ?(start+end)/2:start+i.q*h/2;
    const controlPoint=ordinate(control);
    curves.push(isQ?`M${a} ${ordinate(start)}L${b} ${ordinate(end)}`:`M${a} ${ordinate(start)}Q${(a+b)/2} ${controlPoint} ${b} ${ordinate(end)}`);
    for(let x=a+5;x<b;x+=9){
      const v=beamOrdinate(i,(x-a)/(b-a)*h)[field];
      if(Math.abs(v)>max*1e-12)hatch.push(`M${x} ${axis}V${ordinate(v)}`);
    }
    for(const s of points){
      const {value,text}=pointValue(g,s);
      const x=coordinates(i.x+s),y=ordinate(value);
      if(labels.some(p=>Math.abs(p.x-x)<1e-6&&Math.abs(p.y-y)<1e-6&&p.text===text))continue;
      labels.push({x,y,text,below:value<0});
    }
    const cuts=[0,...g.zeros,h];
    cuts.slice(0,-1).forEach((s,j)=>{
      const end=cuts[j+1]!,middle=(s+end)/2;
      const value=(x:number)=>beamOrdinate(i,x-i.x)[field];
      const sign=Math.sign(value(i.x+middle));
      if(sign)regions.push({start:i.x+s,end:i.x+end,sign,value});
    });
  }
  if(previous!==0)jumps.push(`M${right} ${ordinate(previous)}V${axis}`);
  const signs:{x:number;y:number;sign:number}[]=[];
  for(let i=0;i<regions.length;){
    const first=regions[i++]!;
    let last=first, widest=first;
    while(i<regions.length&&near(last.end,regions[i]!.start)&&last.sign===regions[i]!.sign&&
      Math.abs(last.value(last.end))>max*1e-12&&Math.abs(regions[i]!.value(regions[i]!.start))>max*1e-12){
      last=regions[i++]!;
      if(last.end-last.start>widest.end-widest.start)widest=last;
    }
    const mid=(widest.start+widest.end)/2;
    const dy=ordinate(widest.value(mid))-axis;
    signs.push({x:coordinates(mid),y:axis+(Math.abs(dy)>34?dy/2:dy+Math.sign(dy)*26),sign:first.sign});
  }
  return <figure className="beam-figure"><figcaption>Эпюра {caption}</figcaption>
    <svg viewBox={`0 0 ${width} 260`} role="img" aria-label={`Эпюра ${caption}, положительные значения выше оси`}>
      <g stroke="#aaa" strokeWidth=".7" strokeDasharray="4 4" fill="none">
        {guides.map((x,i)=><path data-projection={x} key={i} d={`M${coordinates(x)} 0V239`}/>)}
      </g>
      <path d={`M${left} ${axis}H${right}`} stroke="#777" fill="none"/>
      <path d={hatch.join("")} stroke="#777" strokeWidth=".65" fill="none"/>
      <path d={jumps.join("")} stroke="black" strokeWidth="1.15" fill="none"/>
      {!isQ&&features?.ranges.map(({start,end})=>{
        const i=intervals.find(v=>near(v.x,start.x));
        return i&&<path key={start.x} data-dangerous-range d={`M${coordinates(start.x)} ${ordinate(i.m)}H${coordinates(end.x)}`}
          stroke="#246b50" strokeWidth="5" fill="none"/>;
      })}
      <path d={curves.join("")} stroke="black" strokeWidth="2" fill="none"/>
      {labels.map((p,i)=><circle key={i} cx={p.x} cy={p.y} r="2.4"/>)}
      {signs.map(({x,y,sign},i)=><g key={i}><circle cx={x} cy={y} r="9" fill="white" stroke="#333"/>
        <text x={x} y={y+4} textAnchor="middle" fontSize="13">{sign>0?"+":"−"}</text></g>)}
      <Labels items={[...labels,...(!isQ&&features?[
        ...features.zeros.filter(p=>p.x>0&&p.x<length).map(p=>({x:coordinates(p.x),y:axis+23,below:true,text:position(p)})),
        ...features.extrema.map(p=>({x:coordinates(p.x),y:axis+55,below:true,text:position(p)})),
      ]:[])]} limit={237}/>
      {!isQ&&features?.peaks.map(p=>{
        const label=labels.filter(l=>near(l.x,coordinates(p.x))).sort((a,b)=>Math.abs(b.y-axis)-Math.abs(a.y-axis))[0];
        return label&&<circle key={p.x} data-dangerous-point cx={label.x} cy={label.y} r="6" fill="none" stroke="#246b50" strokeWidth="1.5"/>;
      })}
      <text x={left} y="254" textAnchor="middle">0</text><text x={right} y="254" textAnchor="middle">{xText(length)}</text>
    </svg>
  </figure>;
}
