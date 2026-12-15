import {useId} from "react";
import {formatNumber,formatSigned} from "../display/formatNumber";
import {useNumberFormat} from "../display/NumberFormat";
import {shearAt,type IBeamStress} from "./iBeamStress";

const top=79, bottom=319, center=(top+bottom)/2;
const sectionX=133, sigmaX=365, tauX=622, reach=90;

function Sign({x,y,value}:{x:number;y:number;value:number}){
  return <g><circle cx={x} cy={y} r="10" fill="white" stroke="#333"/>
    <text x={x} y={y+5} textAnchor="middle">{value>0?"+":"−"}</text></g>;
}

function Ordinate({x,y,labelX,labelY,value,anchor="middle"}:{
  x:number;y:number;labelX:number;labelY:number;value:string;anchor?:"middle"|"start"|"end";
}){
  const tipY=labelY<y?labelY+4:labelY-14;
  return <g>
    <path d={`M${x} ${y}L${labelX} ${tipY}`} stroke="#666" strokeWidth=".8" fill="none"/>
    <circle cx={x} cy={y} r="1.8" fill="#222"/>
    <text data-stress-ordinate x={labelX} y={labelY} textAnchor={anchor}>{value}</text>
  </g>;
}

export function IBeamDiagrams({result:r}:{result:IBeamStress}){
  const id=useId(),{n,signed}=useNumberFormat();
  const {h,b,d,t}=r.profile;
  const scale=(bottom-top)/h;
  const left=sectionX-b*scale/2,right=sectionX+b*scale/2;
  const webLeft=sectionX-d*scale/2,webRight=sectionX+d*scale/2;
  const join=top+t*scale, lower=bottom-t*scale;
  const shape=`M${left} ${top}H${right}V${join}H${webRight}V${lower}H${right}V${bottom}H${left}V${lower}H${webLeft}V${join}H${left}Z`;
  const atY=(y:number)=>center-y*scale;
  const sigmaTop=-r.sigmaTop; // The diagram uses positive compression.
  const sx=(v:number)=>sigmaX+(sigmaTop===0?0:reach*(v/Math.abs(sigmaTop)));
  const tx=(v:number)=>tauX+(r.tauMax===0?0:reach*(v/Math.abs(r.tauMax)));
  const txAt=(y:number,part:"flange"|"web")=>tx(shearAt(r,y,part));
  const quadratic=(a:number,b:number,part:"flange"|"web")=>{
    const xa=txAt(a,part),xb=txAt(b,part),xm=txAt((a+b)/2,part);
    return `Q${2*xm-(xa+xb)/2} ${atY((a+b)/2)} ${xb} ${atY(b)}`;
  };
  const tauCurve=`M${tauX} ${top}${quadratic(r.c,r.webEdge,"flange")}H${tx(r.tauWeb)}
    ${quadratic(r.webEdge,0,"web")}${quadratic(0,-r.webEdge,"web")}H${tx(r.tauFlange)}
    ${quadratic(-r.webEdge,-r.c,"flange")}Z`;
  const dimension={markerStart:`url(#${id}-arrow)`,markerEnd:`url(#${id}-arrow)`};
  const tauSign=Math.sign(r.tauMax);
  const stressText=(value:number)=>value===0?"0":signed(value/1e6);
  return <svg className="i-beam-diagrams" viewBox="0 0 875 386" role="img" aria-label="Сечение двутавра и эпюры σ и τ">
    <defs>
      <marker id={id+"-arrow"} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0 0L8 4 0 8Z" fill="#333"/>
      </marker>
      <pattern id={id+"-section"} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0V7" stroke="#666" strokeWidth="1.2"/>
      </pattern>
      <pattern id={id+"-stress"} width="8" height="7" patternUnits="userSpaceOnUse">
        <path d="M0 1H8" stroke="#777" strokeWidth=".7"/>
      </pattern>
    </defs>
    <g fontSize="19" fontWeight="600" textAnchor="middle">
      <text x={sectionX} y="25">Сечение</text><text x={sigmaX} y="25">σ, МПа</text><text x={tauX} y="25">τ, МПа</text>
    </g>
    <g stroke="#aaa" strokeWidth=".8" strokeDasharray="5 6" fill="none">
      <path d={`M${right+8} ${top}H803M${right+8} ${bottom}H803M28 ${center}H803`}/>
    </g>
    <path d={shape} fill={`url(#${id}-section)`} stroke="#111" strokeWidth="1.7"/>
    <g fill="none" stroke="#333" strokeWidth=".9">
      <path d={`M${left-4} ${top}H21M${left-4} ${bottom}H21M${left} ${bottom+6}V354M${right} ${bottom+6}V354`}/>
      <path {...dimension} d={`M25 ${top}V${bottom}`}/>
      <path {...dimension} d={`M${left} 351H${right}`}/>
      <path d={`M${right+5} ${top}H215M${right+5} ${join}H215`}/>
      <path d={`M210 ${top-24}V${top}`} markerEnd={dimension.markerEnd}/>
      <path d={`M210 ${join+24}V${join}`} markerEnd={dimension.markerEnd}/>
      <path d={`M${webLeft-27} ${center+53}H${webLeft}`} markerEnd={dimension.markerEnd}/>
      <path d={`M${webRight+27} ${center+53}H${webRight}`} markerEnd={dimension.markerEnd}/>
    </g>
    <g fontSize="14" textAnchor="middle">
      <text transform={`translate(16 ${center}) rotate(-90)`}>h = {n(h*1000)} мм</text>
      <text x={sectionX} y="371">b = {n(b*1000)} мм</text>
      <text x="218" y={top-25} textAnchor="start">t = {n(t*1000)} мм</text>
      <text x={webRight+31} y={center+48} textAnchor="start">d = {n(d*1000)} мм</text>
    </g>
    <g stroke="#222" fill="none" strokeWidth="1">
      <path d={`M${sigmaX} ${top-7}V${bottom+7}M${tauX} ${top-7}V${bottom+7}`}/>
      {sigmaTop!==0&&<path data-stress-contour="sigma" d={`M${sigmaX} ${top}H${sx(sigmaTop)}L${sx(-sigmaTop)} ${bottom}H${sigmaX}`}
        fill={`url(#${id}-stress)`} strokeWidth="1.7"/>}
      {tauSign!==0&&<path data-stress-contour="tau" d={tauCurve} fill={`url(#${id}-stress)`} strokeWidth="1.7"/>}
    </g>
    <g fontSize="15">
      <Ordinate x={sx(sigmaTop)} y={top} labelX={sx(sigmaTop)} labelY={top-19} value={stressText(sigmaTop)}/>
      <Ordinate x={sigmaX} y={center} labelX={sigmaX+35} labelY={center-8} value="0" anchor="start"/>
      <Ordinate x={sx(-sigmaTop)} y={bottom} labelX={sx(-sigmaTop)} labelY={bottom+28} value={stressText(-sigmaTop)}/>
      <text data-stress-ordinate x={tauX} y={top-13} textAnchor="middle">0</text>
      <text data-stress-ordinate x={tauX} y={bottom+22} textAnchor="middle">0</text>
    </g>
    {sigmaTop!==0&&<>
      <Sign x={sigmaX+Math.sign(sigmaTop)*24} y={top+37} value={sigmaTop}/>
      <Sign x={sigmaX-Math.sign(sigmaTop)*24} y={bottom-37} value={-sigmaTop}/>
    </>}
    {tauSign!==0&&<Sign x={tauX+tauSign*30} y={center+23} value={r.tauMax}/>}
    <g fontSize="15">
      {tauSign!==0&&[{at:join,labelY:top-32},{at:lower,labelY:bottom+45}].map(({at,labelY})=><g key={at}>
        <g data-tau-junction="flange">
          <Ordinate x={tx(r.tauFlange)} y={at} labelX={tauX-tauSign*65} labelY={labelY} value={formatSigned(r.tauFlange/1e6,1)}/>
        </g>
        <g data-tau-junction="web">
          <Ordinate x={tx(r.tauWeb)} y={at} labelX={tauX+tauSign*122} labelY={labelY} value={formatSigned(r.tauWeb/1e6,1)}/>
        </g>
      </g>)}
      <Ordinate x={tx(r.tauMax)} y={center} labelX={tauX+(tauSign<0?-112:112)} labelY={center-8}
        value={formatNumber(r.tauMax/1e6,1)} anchor={tauSign<0?"end":"start"}/>
    </g>
  </svg>;
}
