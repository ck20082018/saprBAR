import type {ReactNode} from "react";
import {profileReference,type RolledProfile} from "../beams/profileCatalog";
import {formatNumber} from "../display/formatNumber";
import {useNumberFormat} from "../display/NumberFormat";
import {IBeamDiagrams} from "./IBeamDiagrams";
import type {IBeamStress,IBeamTransfer} from "./iBeamStress";

export function ProfileProperties({profile:p}:{profile:RolledProfile}){
  const {n}=useNumberFormat();
  const values=[
    ["h",p.h*1e3,"мм"],["b",p.b*1e3,"мм"],["d",p.d*1e3,"мм"],["t",p.t*1e3,"мм"],
    ["A",p.area*1e4,"см²"],["Iₓ",p.ix*1e8,"см⁴"],["Wₓ",p.wx*1e6,"см³"],["Sₓ",p.sx===null?null:p.sx*1e6,"см³"],
  ] as const;
  return <p className="i-beam-properties" aria-label="Характеристики профиля">
    {values.map(([symbol,value,unit],index)=><span key={symbol}>
      {symbol} = {value===null?"—":`${n(value)} ${unit}`}{index===values.length-1?".":", "}
    </span>)}
  </p>;
}

export function SigmaOverstress({result}:{result:IBeamStress}){
  const {n}=useNumberFormat();
  const {sigmaOK,delta,fit}=result;
  if(sigmaOK)return null;
  return <p role="status">Перенапряжение по σ на <strong>{n(delta)}%</strong>
    {fit&&`, ${fit.status==="within"?"в пределах":"выше"} допуска +${fit.percent}%`}.</p>;
}

export function IBeamReport({result:r,transfer,factorInput,invalidFactor}:{
  result:IBeamStress;transfer?:IBeamTransfer|undefined;factorInput:ReactNode;invalidFactor:boolean;
}){
  const {n}=useNumberFormat();
  const p=r.profile,{moment,shear,allowableSigma}=r.loads;
  const stress=(value:number)=>`${n(value/1e6)} МПа`;
  const tauStress=(value:number)=>`${formatNumber(value/1e6,1)} МПа`;
  const {factor,optimalFactor,allowableTau}=r.tauCheck;
  const factorText=(value:number)=>String(value).replace(".",",");
  const q=`(${n(shear/1e3)} · 10³)`, m=`(${n(moment/1e3)} · 10³)`;
  const ix=`(${n(p.ix*1e8)} · 10⁻⁸)`;
  const pair=(v:number,unit:string)=>`${n(v)} ${unit}`;
  const tauRow=(symbol:ReactNode,s:number,width:number,value:number)=>
    <p>{symbol} = {q} · ({n(s*1e6)} · 10⁻⁶) / [{ix} · ({n(width*1e3)} · 10⁻³)] = <strong>{tauStress(value)}</strong>.</p>;
  return <article className="i-beam-report" aria-label={`Расчёт двутавра № ${p.number}`}>
    <h2>Двутавр № {p.number} · ГОСТ {p.standard}</h2>
    <ProfileProperties profile={p}/>
    <p>M = {pair(moment/1e3,"кН·м")}, Q = {pair(shear/1e3,"кН")}, [σ] = {stress(allowableSigma)}.</p>
    {transfer&&<p>Усилия из раздела «Балки». |M|<sub>max</sub> при x = {pair(transfer.momentX,"м")}, |Q|<sub>max</sub> при x = {pair(transfer.shearX,"м")}. Координаты отсчитываются от левого края балки.</p>}
    <IBeamDiagrams result={r}/>
    <p className="i-beam-caption">Учебная модель с прямоугольными полками. Ось y направлена вверх. Положительное σ означает сжатие, знак τ совпадает со знаком Q.</p>
    <div className="i-beam-report-block">
      <h3>Нормальные напряжения</h3>
      <p>σ(y) = My/Iₓ. При y = h/2 получаем σ<sub>верх</sub> = {m} · ({n(r.c*1e3)} · 10⁻³) / {ix} = {stress(-r.sigmaTop)}.</p>
      <p>Для проверки |σ|<sub>max</sub> = |M|/Wₓ = ({n(Math.abs(moment)/1e3)} · 10³) / ({n(p.wx*1e6)} · 10⁻⁶) = <strong>{stress(r.sigmaMax)}</strong>.</p>
    </div>
    <div className="i-beam-report-block">
      <h3>Касательные напряжения</h3>
      <p>τ = Q·S/(Iₓ·w), где w — ширина сечения на уровне расчёта. Статический момент одной полки S<sub>п</sub> = b·t·(h/2 − t/2) =
        {" "}{n(p.b*1e3)} · {n(p.t*1e3)} · ({n(p.h*1e3)}/2 − {n(p.t*1e3)}/2) мм³ = {pair(r.flangeMoment*1e6,"см³")}.</p>
      {tauRow("τ₁",r.flangeMoment,p.b,r.tauFlange)}
      {tauRow("τ₂",r.flangeMoment,p.d,r.tauWeb)}
      {tauRow(<>τ<sub>max</sub></>,r.sx,p.d,r.tauMax)}
      <p>На наружных гранях τ = 0 МПа. Ординаты в стенке соединены параболой по значениям на границе и на оси.</p>
      <div className="i-beam-factor">
        <p>[τ] = (0,5…0,6) · [σ]{!invalidFactor&&<> = {factorText(factor)} · {n(allowableSigma/1e6)} = <strong>{stress(allowableTau)}</strong>.</>}</p>
        {factorInput}
      </div>
      {invalidFactor&&<p role="alert">Введите k от 0,5 до 0,6 или очистите поле для автоподбора.</p>}
      {!invalidFactor&&optimalFactor===null&&<p>В диапазоне 0,5–0,6 подходящего коэффициента нет.</p>}
    </div>
    <p className="i-beam-caption i-beam-screen-only">Источник характеристик — <a href={profileReference("8239-72").source}>ГОСТ 8239-72, таблица 1</a>.
      {p.number==="22"&&" Для № 22 принято A = 30,6 см² по ГОСТ. В рукописи и на фото таблицы указано 36 см². Подписи τ на эскизе заменены ординатами, полученными по формуле Журавского."}</p>
  </article>;
}
