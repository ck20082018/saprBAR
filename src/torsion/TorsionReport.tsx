import type { Ref } from "react";
import type { Shaft, TorsionResult } from "./solve";
import { TorsionFigures } from "./TorsionFigures";
import { reportNumber as n } from "./reportNumbers";

const subscript = (value: number) => String(value).replace(/[0-9]/g, digit => "₀₁₂₃₄₅₆₇₈₉"[Number(digit)]!);
const moment = (value: number) => n(value / 1e3);
const stress = (value: number) => n(value / 1e6);
const sum = (values: number[]) => values.map(v => v < 0 ? "(−" + n(-v) + ")" : n(v)).join(" + ");
const maxAbs = (values: number[]) => Math.max(...values.map(Math.abs));

function Equilibrium({ shaft, result, names }: { shaft: Shaft; result: TorsionResult; names: string[] }) {
  const given = shaft.moments.filter((_, i) => shaft.fixed || i !== shaft.unknown);
  const known = given.reduce((a, b) => a + b, 0);
  const moments = sum(given.filter(Boolean).map(t => t / 1e3)) || "0";
  if (!shaft.fixed) return <>
    <p>Подшипники идеальные. Их крутящие реакции равны нулю. Отсчёт углов ведём от левого конца вала, φ₀ = 0 при x = 0 м.</p>
    <p className="torsion-equation">ΣM = 0. {names[shaft.unknown]} = −ΣM<sub>зад</sub> = −({moments}) = {moment(result.loads[shaft.unknown]!)} кН·м.</p>
  </>;

  return <>
    <p>Заделки A и B удерживают оба конца вала, поэтому φ₀ = φ<sub>{shaft.lengths.length}</sub> = 0 рад.</p>
    <p className="torsion-equation">ΣM = M<sub>A</sub> + ΣM<sub>зад</sub> + M<sub>B</sub> = 0.<br/>
      ΣM<sub>зад</sub> = {moments} = {moment(known)} кН·м.</p>
    <p className="torsion-equation">Σ(Mк<sub>i</sub>ℓ<sub>i</sub> / GJ<sub>i</sub>) = φ<sub>B</sub> − φ<sub>A</sub> = 0.<br/>
      Mк<sub>i</sub> = M<sub>A</sub> + S<sub>i</sub>, где S<sub>i</sub> — сумма заданных моментов слева от сечения.<br/>
      J<sub>i</sub> = π(k<sub>i</sub>d)⁴/32. После сокращения общего множителя 32/(Gπd⁴) получаем
      Σ((M<sub>A</sub> + S<sub>i</sub>)w<sub>i</sub>) = 0, где w<sub>i</sub> = ℓ<sub>i</sub>/k<sub>i</sub>⁴.</p>
    <p className="torsion-equation">M<sub>A</sub> = −Σ(S<sub>i</sub>w<sub>i</sub>)/Σw<sub>i</sub><br/>
      = −({result.partial.map((t, i) => `(${moment(t)} · ${n(result.weights[i]!)})`).join(" + ")}) /
      ({sum(result.weights)}) = {moment(result.left)} кН·м. В подстановке S<sub>i</sub> в кН·м, w<sub>i</sub> в м.<br/>
      M<sub>B</sub> = −M<sub>A</sub> − ΣM<sub>зад</sub> = −({moment(result.left)}) − ({moment(known)}) = {moment(result.right)} кН·м.</p>
  </>;
}

function DiameterLimits({ shaft, result, criterion }: {
  shaft: Shaft; result: TorsionResult; criterion: "strength" | "rigidity";
}) {
  const strength = criterion === "strength";
  const values = strength ? result.strengthBySegment : result.rigidityBySegment;
  const min = result[criterion];
  const symbol = strength ? "пр" : "ж";
  const governing = values.flatMap((v, i) => v === min ? [i + 1] : []);
  return <>
    {strength
      ? <p className="torsion-equation">|Mк<sub>i</sub>|/W<sub>i</sub> ≤ [τ] ⇒ d ≥ max d<sub>пр,i</sub>, где d<sub>пр,i</sub> = ∛(16|Mк<sub>i</sub>|/(π[τ]k<sub>i</sub>³)).</p>
      : <p className="torsion-equation">|Mк<sub>i</sub>|/(GJ<sub>i</sub>) ≤ [θ] ⇒ d ≥ max d<sub>ж,i</sub>, где d<sub>ж,i</sub> = ⁴√(32|Mк<sub>i</sub>|/(πG[θ]k<sub>i</sub>⁴)).</p>}
    <div className="torsion-substitutions">{result.segments.map((v, i) => {
      const t = moment(Math.abs(v.torque));
      const ratio = n(shaft.ratios[i]!);
      return <p key={i} className="torsion-equation">d<sub>{symbol},{i + 1}</sub> = {strength
        ? `∛((16 · ${t} · 10³)/(π · ${stress(result.allowable)} · 10⁶ · (${ratio})³))`
        : `⁴√((32 · ${t} · 10³)/(π · ${n(shaft.shear / 1e9)} · 10⁹ · ${n(shaft.twistLimit)} · (${ratio})⁴))`}
        {" = "}{n(values[i]!)} м.</p>;
    })}</div>
    <p><strong>d<sub>{symbol}</sub> = {n(min)} м.</strong> {governing.length === 1 ? "Определяющий участок" : "Определяющие участки"} № {governing.join(", ")}.</p>
  </>;
}

function SectionFields({ shaft, segments, diameter }: { shaft: Shaft; segments: TorsionResult["segments"]; diameter: number }) {
  return <>
    <p>τ<sub>i</sub> = Mк<sub>i</sub>/W<sub>i</sub>, θ<sub>i</sub> = Mк<sub>i</sub>/(GJ<sub>i</sub>),
      Δφ<sub>i</sub> = θ<sub>i</sub>ℓ<sub>i</sub>, φ<sub>i</sub> = φ<sub>i−1</sub> + Δφ<sub>i</sub>.
      Индекс φ соответствует правому узлу участка. Начальный угол φ₀ = 0 рад.</p>
    {segments.map((v, i) => {
      const phi = shaft.fixed && i === segments.length - 1 ? 0 : v.phi;
      return <div key={i} className="torsion-fields-block">
        <h3>Участок {i + 1} · x = {n(v.start)}…{n(v.end)} м</h3>
        <p className="torsion-equation">D<sub>{i + 1}</sub> = {n(shaft.ratios[i]!)} · {n(diameter)} = {n(v.d)} м.<br/>
          J<sub>{i + 1}</sub> = π · ({n(v.d)})⁴/32 = {n(v.polarInertia)} м⁴.<br/>
          W<sub>{i + 1}</sub> = π · ({n(v.d)})³/16 = {n(v.polarModulus)} м³.<br/>
          τ<sub>{i + 1}</sub> = (({moment(v.torque)} · 10³)/({n(v.polarModulus)})) · 10⁻⁶ = {stress(v.stress)} МПа.<br/>
          θ<sub>{i + 1}</sub> = ({moment(v.torque)} · 10³)/({n(shaft.shear / 1e9)} · 10⁹ · {n(v.polarInertia)}) = {n(v.rate)} м⁻¹.<br/>
          Δφ<sub>{i + 1}</sub> = ({n(v.rate)}) · {n(shaft.lengths[i]!)} = {n(v.increment)} рад.<br/>
          φ<sub>{i + 1}</sub> = {sum([v.angle, v.increment])} = {n(phi)} рад.</p>
      </div>;
    })}
  </>;
}

export type TorsionReportAppearance = "standard" | "alternative";

export function TorsionReport({ shaft, result, title, appearance = "standard", namedNodes, reportRef }: {
  shaft: Shaft; result: TorsionResult; title: string; appearance?: TorsionReportAppearance;
  namedNodes?: number[] | undefined; reportRef?: Ref<HTMLElement>;
}) {
  const names = shaft.moments.map((_, i) => {
    const index = namedNodes?.indexOf(i) ?? -1;
    return index >= 0 ? "M" + subscript(index + 1) : namedNodes ? "M[" + i + "]" : "M" + subscript(i);
  });
  const initialRate = maxAbs(result.initial.map(v => v.rate));
  const strengthSuffices = result.strength >= result.rigidity;
  const finalRate = maxAbs(result.segments.map(v => v.rate));
  const finalStress = maxAbs(result.segments.map(v => v.stress));
  return <article ref={reportRef} className="torsion-report" data-appearance={appearance}>
    <header className="torsion-report-heading">
      <h1>Расчёт вала на кручение</h1>
      <p>{title}</p>
    </header>
    <TorsionFigures shaft={shaft} result={result} momentNames={names}/>
    <section className="torsion-solution">
      <h2>1. Исходные данные и равновесие</h2>
      <p>σ<sub>т</sub> = {stress(shaft.yieldStress)} МПа, n<sub>т</sub> = {n(shaft.safety)}, G = {n(shaft.shear / 1e9)} ГПа,
        [θ] = {n(shaft.twistLimit)} м⁻¹.</p>
      <table>
        <thead><tr><th>Участок i</th><th>x<sub>i−1</sub>…x<sub>i</sub>, м</th><th>Длина ℓ<sub>i</sub>, м</th><th>Диаметр D<sub>i</sub> = k<sub>i</sub>d</th></tr></thead>
        <tbody>{result.segments.map((v, i) => <tr key={i}><th scope="row">{i + 1}</th>
          <td>{n(v.start)}…{n(v.end)}</td><td>{n(shaft.lengths[i]!)}</td><td>{shaft.ratios[i] === 1 ? "d" : `${n(shaft.ratios[i]!)} · d`}</td></tr>)}</tbody>
      </table>
      <p>Исходные моменты в узлах, кН·м. {shaft.moments.flatMap((t, i) => namedNodes && !namedNodes.includes(i) ? [] :
        [`${names[i]} (x = ${n(i === 0 ? 0 : result.segments[i - 1]!.end)} м) = ${!shaft.fixed && i === shaft.unknown ? "?" : moment(t)}`]).join(", ")}.</p>
      <Equilibrium shaft={shaft} result={result} names={names}/>
      <h2>2. Крутящие моменты методом сечений</h2>
      <p>Оставляем часть вала слева от сечения. Ордината Mк<sub>i</sub> равна алгебраической сумме внешних моментов на этой части{shaft.fixed ? ", включая реакцию заделки A" : ""}. Знак τ<sub>i</sub> и θ<sub>i</sub> совпадает со знаком Mк<sub>i</sub>.</p>
      <div className="torsion-substitutions">{result.segments.map((v, i) => {
        const terms = [...(shaft.fixed ? [result.left] : []), ...result.loads.slice(0, i + 1)].filter(Boolean);
        return <p key={i} className="torsion-equation">Mк<sub>{i + 1}</sub> = {sum(terms.map(t => t / 1e3)) || "0"} = {moment(v.torque)} кН·м.</p>;
      })}</div>
      <h2>3. Базовый диаметр по прочности</h2>
      <p className="torsion-equation">J<sub>i</sub> = πD<sub>i</sub>⁴/32, W<sub>i</sub> = πD<sub>i</sub>³/16.<br/>
        [τ] = σ<sub>т</sub>/(2n<sub>т</sub>) = {stress(shaft.yieldStress)}/(2 · {n(shaft.safety)}) = {stress(result.allowable)} МПа.</p>
      <p>В подстановках переводим кН·м в Н·м множителем 10³, МПа в Па множителем 10⁶, ГПа в Па множителем 10⁹.</p>
      <DiameterLimits shaft={shaft} result={result} criterion="strength"/>
      <h2>4. Напряжения и углы при d<sub>пр</sub> = {n(result.strength)} м</h2>
      <SectionFields shaft={shaft} segments={result.initial} diameter={result.strength}/>
      <p>max |θ<sub>i</sub>| = {n(initialRate)} м⁻¹ {strengthSuffices ? "≤" : ">"} [θ] = {n(shaft.twistLimit)} м⁻¹.
        {" "}{strengthSuffices ? "Диаметр по прочности уже удовлетворяет условию жёсткости." : "Условие жёсткости требует увеличить диаметр."}</p>
      <h2>5. Диаметр по жёсткости и итоговая проверка</h2>
      <DiameterLimits shaft={shaft} result={result} criterion="rigidity"/>
      <p className="torsion-equation">d = max(d<sub>пр</sub>, d<sub>ж</sub>) = max({n(result.strength)}, {n(result.rigidity)}) = {n(result.diameter)} м.</p>
      {strengthSuffices && <p>Итоговый диаметр равен диаметру по прочности. Обе серии эпюр показывают одинаковые значения в указанных масштабах.</p>}
      <SectionFields shaft={shaft} segments={result.segments} diameter={result.diameter}/>
      <p className="torsion-equation">max |τ<sub>i</sub>| = {stress(finalStress)} МПа ≤ [τ] = {stress(result.allowable)} МПа.<br/>
        max |θ<sub>i</sub>| = {n(finalRate)} м⁻¹ ≤ [θ] = {n(shaft.twistLimit)} м⁻¹.</p>
      <p><strong>Условия прочности и жёсткости выполнены. Базовый диаметр d = {n(result.diameter)} м ({n(result.diameter * 1000)} мм).</strong></p>
    </section>
  </article>;
}
