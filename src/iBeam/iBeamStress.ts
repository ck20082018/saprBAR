import type {BeamStudy} from "../beams/beamStudy";
import type {RolledProfile} from "../beams/profileCatalog";

export const sigmaTolerances=[0,5,10,15] as const;
type SigmaTolerance = typeof sigmaTolerances[number];
export type StressLoads = {moment:number; shear:number; allowableSigma:number; sigmaTolerance?:SigmaTolerance; tauFactor?:number};
export type IBeamTransfer = Pick<StressLoads,"moment"|"shear"|"allowableSigma"> & {
  momentX:number; shearX:number; profile?:string; beam?:BeamStudy;
};

// SI throughout. Model and sign convention: docs/i-beam-stress.md.
export function solveIBeam(profile:RolledProfile,loads:Omit<StressLoads,"moment"> & {moment:number|"auto"}) {
  const {h,b,d,t,area,ix,wx,sx}=profile;
  const {shear,allowableSigma,sigmaTolerance=0}=loads;
  if(sx===null||![h,b,d,t,area,ix,wx,sx].every(v=>Number.isFinite(v)&&v>0)||2*t>=h||d>b)
    throw new Error("Сортамент не содержит допустимых характеристик этого профиля.");
  if(!Number.isFinite(allowableSigma)||allowableSigma<=0)
    throw new Error("Допускаемое напряжение [σ] должно быть положительным.");

  const c=h/2, webEdge=c-t, flangeMoment=b*t*(c-t/2);
  // Invert the diagram ordinate at y = h/2 (docs/i-beam-stress.md).
  const moment=loads.moment==="auto"?allowableSigma*(ix/c):loads.moment;
  if(![moment,shear].every(Number.isFinite))throw new Error("Укажите конечные значения момента M и поперечной силы Q.");
  if(sx<flangeMoment)throw new Error("Табличный Sₓ меньше статического момента полки.");
  const sigmaTop=-moment*c/ix;
  const sigmaMax=Math.abs(moment)/wx;
  const tauFlange=shear*flangeMoment/(ix*b);
  const tauWeb=shear*flangeMoment/(ix*d);
  const tauMax=shear*sx/(ix*d);
  const sigmaUsage=sigmaMax/allowableSigma;
  const delta=(sigmaUsage-1)*100;
  const epsilon=8*Number.EPSILON;
  if(loads.moment==="auto"&&Math.abs(-sigmaTop/allowableSigma-1)>epsilon)
    throw new Error("Не удалось подобрать момент с требуемой точностью.");
  // docs/i-beam-stress.md: minimum k satisfying |τmax| ≤ k·[σ].
  const requiredFactor=Math.abs(tauMax)/allowableSigma;
  const optimalFactor=requiredFactor>0.6+epsilon?null:Math.min(0.6,Math.max(0.5,requiredFactor));
  const factor=loads.tauFactor??optimalFactor??0.6;
  if(!Number.isFinite(factor)||factor<0.5||factor>0.6)
    throw new Error("Введите коэффициент от 0,5 до 0,6 или очистите поле для автоподбора.");
  const allowableTau=factor*allowableSigma;
  if(!Number.isFinite(requiredFactor)||allowableTau<=0)
    throw new Error("Результат выходит за численный диапазон.");
  const tauCheck={factor,optimalFactor,allowableTau,ok:requiredFactor<=factor+epsilon};
  const sigmaOK=sigmaUsage<=1+epsilon;
  const upper=1+sigmaTolerance/100;
  const fit=sigmaTolerance===0?null:{
    percent:sigmaTolerance,maximum:allowableSigma*upper,
    status:sigmaUsage>upper+epsilon?"above" as const:"within" as const,
  };
  if(![sigmaTop,sigmaMax,tauFlange,tauWeb,tauMax,delta,fit?.maximum??0].every(Number.isFinite))
    throw new Error("Результат выходит за численный диапазон.");

  return {profile,loads:{...loads,moment},c,webEdge,sx,flangeMoment,sigmaTop,sigmaMax,tauFlange,tauWeb,tauMax,tauCheck,sigmaOK,delta,fit};
}

export type IBeamStress = ReturnType<typeof solveIBeam>;

/** Shear distribution through the rectangular flange/web model. */
export function shearAt(result:IBeamStress,y:number,part:"flange"|"web") {
  const {c,webEdge,tauFlange,tauWeb,tauMax}=result;
  if(part==="flange"){
    const distance=Math.abs(y);
    return tauFlange*((c-distance)*(c+distance))/((c-webEdge)*(c+webEdge));
  }
  return tauMax+(tauWeb-tauMax)*(y/webEdge)**2;
}
