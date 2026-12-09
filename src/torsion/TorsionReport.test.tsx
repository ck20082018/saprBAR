// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { layouts, tableShaft, variants } from "./catalog";
import { solveTorsion } from "./solve";
import { TorsionReport, type TorsionReportAppearance } from "./TorsionReport";

function render(shaft: ReturnType<typeof tableShaft>, appearance?: TorsionReportAppearance) {
  const result = solveTorsion(shaft);
  const html = renderToStaticMarkup(<TorsionReport shaft={shaft} result={result} title="Таблица 5"
    {...(appearance === undefined ? {} : { appearance })}/>);
  const fragment = document.createElement("template");
  fragment.innerHTML = html;
  return fragment.content;
}

it("каждый вариант получает собственную продольную координату и семь эпюр в установленном порядке", () => {
  for (const row of variants) {
    const shaft = tableShaft(row);
    const report = render(shaft);
    expect(shaft.bearings).toEqual(layouts[row[0]! - 1]!.bearings);
    const drawings = [...report.querySelectorAll("svg")];
    expect(drawings.map(svg => svg.getAttribute("aria-label"))).toEqual([
      "Расчётная схема вала",
      "Крутящий момент Mк, кН·м",
      "Касательные напряжения τ по прочности, МПа",
      "Накопленный угол φ по прочности, ×10⁻⁴ рад",
      "Относительный угол θ по прочности, ×10⁻⁴ м⁻¹",
      "Относительный угол θ после проверки жёсткости, м⁻¹",
      "Накопленный угол φ после проверки жёсткости, рад",
      "Касательные напряжения τ после проверки жёсткости, МПа",
    ]);
    const boundaries = (svg: SVGElement) => [...svg.querySelectorAll(".torsion-boundary")].map(line => Number(line.getAttribute("x1")));
    const nodes = boundaries(drawings[0]!);
    const total = shaft.lengths.reduce((sum, length) => sum + length, 0);
    shaft.lengths.forEach((length, i) => expect((nodes[i + 1]! - nodes[i]!) / (nodes.at(-1)! - nodes[0]!)).toBeCloseTo(length / total, 12));
    drawings.slice(1).forEach(svg => expect(boundaries(svg)).toEqual(nodes));
    for (const index of [1, 2, 4, 5, 7]) {
      const points = drawings[index]!.querySelector("polyline")!.getAttribute("points")!.split(" ");
      for (let i = 0; i < points.length; i += 2) {
        expect(points[i]!.split(",")[1]).toBe(points[i + 1]!.split(",")[1]);
      }
    }
    for (const index of [3, 6]) {
      const points = drawings[index]!.querySelector("polyline")!.getAttribute("points")!.split(" ");
      for (let i = 1; i < points.length - 1; i += 2) expect(points[i]).toBe(points[i + 1]);
    }
  }
});

it("при достаточной жёсткости показывает обе серии с равными расчётными значениями", () => {
  const shaft = { ...tableShaft(variants[26]!), twistLimit: 1 };
  const result = solveTorsion(shaft);
  expect(result.diameter).toBe(result.strength);
  expect(result.segments).toEqual(result.initial);
  const report = render(shaft);
  expect(report.textContent).toContain("Диаметр по прочности уже удовлетворяет условию жёсткости");
  const plots = [...report.querySelectorAll("svg polyline")].map(shape => shape.getAttribute("points"));
  expect(plots).toHaveLength(7);
  expect(plots[1]).toBe(plots[6]);
  expect(plots[2]).toBe(plots[5]);
  expect(plots[3]).toBe(plots[4]);
});

it("спиральная штриховка только на ненулевых участках Mк, в заголовках напряжений греческая τ", () => {
  const shaft = tableShaft(variants[26]!);
  const drawings = [...render(shaft).querySelectorAll("svg")];
  const spirals = drawings[1]!.querySelectorAll(".torsion-spiral");
  expect(spirals).toHaveLength(5);
  const shaftBoundaries = [...drawings[1]!.querySelectorAll(".torsion-boundary")].map(line => Number(line.getAttribute("x1")));
  const ordinates = drawings[1]!.querySelector("polyline")!.getAttribute("points")!.split(" ");
  const axis = Number(ordinates[0]!.split(",")[1]);
  spirals.forEach((spiral, i) => {
    const start = shaftBoundaries[i + 1]!, end = shaftBoundaries[i + 2]!;
    const edge = Number(ordinates[2 * (i + 1)]!.split(",")[1]);
    for (const [, x, y] of spiral.getAttribute("d")!.matchAll(/[ML]([\d.]+) ([\d.]+)/g)) {
      expect(Number(x)).toBeGreaterThanOrEqual(start);
      expect(Number(x)).toBeLessThanOrEqual(end);
      expect(Number(y)).toBeGreaterThanOrEqual(Math.min(axis, edge));
      expect(Number(y)).toBeLessThanOrEqual(Math.max(axis, edge));
    }
  });
  drawings.slice(2).forEach(svg => expect(svg.querySelector(".torsion-spiral")).toBeNull());
  for (const index of [2, 7]) expect(drawings[index]!.querySelector("text.torsion-svg-title tspan")?.textContent).toBe("τ");
});

it("оформление меняет представление одного отчёта, включая расчёт и все рисунки", () => {
  const shaft = tableShaft(variants[26]!);
  const standard = render(shaft).querySelector("article")!;
  const alternative = render(shaft, "alternative").querySelector("article")!;
  expect(standard.dataset.appearance).toBe("standard");
  expect(alternative.dataset.appearance).toBe("alternative");
  expect(alternative.innerHTML).toBe(standard.innerHTML);
});
