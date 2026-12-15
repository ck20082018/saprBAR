// @vitest-environment jsdom
import {act} from "react";
import {createRoot} from "react-dom/client";
import {expect, it, vi} from "vitest";
import App from "../App";
import savedMotionProject from "../../examples/vereshchagin-variant-12.saprbar.json";
import {parseProjectJson} from "../model";
import type {BeamStudy} from "./beamStudy";
import {studyBeam} from "./solveNormalizedBeam";
import {defaultSizing} from "./sizeBeam";

const motionStudy=parseProjectJson(JSON.stringify(savedMotionProject)).beamStudy!;
const {motion: _motion,...baseStudy}=motionStudy;
const sizingStudy:BeamStudy={...baseStudy,settings:defaultSizing,selected:"",label:"РГР · вариант № 12"};

async function openSavedBeam(study:BeamStudy) {
  const input=document.querySelector<HTMLInputElement>('.app-header input[type="file"]')!;
  const source=JSON.stringify({...savedMotionProject,beamStudy:study});
  Object.defineProperty(input,"files",{configurable:true,value:[{text:async()=>source}]});
  await act(async()=>input.dispatchEvent(new Event("change",{bubbles:true})));
  await click("Балки");
}

const pdf=vi.hoisted(()=>({export:vi.fn()}));
vi.mock("../editor/exportReportPdf",()=>({exportReportPdf:pdf.export}));

Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});

async function click(label:string) {
  const button=[...document.querySelectorAll("button")].find(b=>b.textContent===label);
  expect(button).toBeDefined();
  await act(async()=>button!.click());
}

async function selectMode(container:HTMLElement,value:"si"|"exact") {
  const mode=container.querySelector<HTMLSelectElement>(".beam-form select")!;
  await act(async()=>{mode.value=value;mode.dispatchEvent(new Event("change",{bubbles:true}));});
}

async function chooseTolerance(value:string) {
  const selector=[...document.querySelectorAll("label")].find(l=>l.firstChild?.textContent==="Допуск по напряжению")!.querySelector("select")!;
  await act(async()=>{selector.value=value;selector.dispatchEvent(new Event("change",{bubbles:true}));});
}

async function edit(label:string,value:string) {
  const field=[...document.querySelectorAll("label")].find(l=>l.textContent===label)?.querySelector("input");
  expect(field).toBeDefined();
  await act(async()=>{
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value")!.set!.call(field,value);
    field!.dispatchEvent(new Event("input",{bubbles:true}));
  });
}

it("открывает балки с главного экрана, рассчитывает, проверяет прочность и скрывает устаревшие эпюры",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  try {
    await act(async()=>root.render(<App/>));
    expect(document.querySelector(".editor-canvas")).toBeNull();
    await click("Балки");
    expect(container.querySelector(".beam-form > .beam-row")?.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelector(".beam-form")?.textContent).not.toMatch(/Дополнительные примеры|пример с максимумом 209\/128|вариант № 12 с подбором|Загрузить пример Верещагина/);
    await selectMode(container,"si");
    await click("Рассчитать балку");
    expect(document.querySelector(".beam-results")!.textContent).toContain("57,122");
    expect(document.querySelectorAll(".beam-results .beam-graphics svg")).toHaveLength(3);
    const strengthLabel="Момент сопротивления W, см³ (необязательно)";
    await edit(strengthLabel,"308");
    expect(document.querySelector(".beam-results")!.textContent).toContain("Условие не выполнено");
    await chooseTolerance("custom");
    await edit("Допуск ±, %","5");
    expect(document.querySelector(".beam-results")!.textContent).toContain("Условие выполнено");
    await edit("Длина, м","11");
    expect(document.querySelector(".beam-results")).toBeNull();
    await click("Вернуться в редактор");
    expect(document.querySelector(".home-actions")).not.toBeNull();
    expect(document.querySelector(".editor-canvas")).toBeNull();
    await click("Балки");
    expect(document.querySelector(".beam-workspace [role=status]")).not.toBeNull();
    await click("Рассчитать балку");
    expect(document.querySelector(".beam-results")).not.toBeNull();
  } finally {
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("показывает таблицу каждого типа и загружает схему 27, вариант 6",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  async function choose(label:string,index:number) {
    const select=[...container.querySelectorAll("label")].find(l=>l.firstChild?.textContent===label)?.querySelector("select");
    expect(select).toBeDefined();
    await act(async()=>{
      select!.selectedIndex=index;
      select!.dispatchEvent(new Event("change",{bubbles:true}));
    });
  }
  try {
    await act(async()=>root.render(<App/>));
    await click("Балки");
    await selectMode(container,"si");
    await choose("Номер схемы",26);
    await choose("Вариант",5);
    const tables=[4,5,6,7,9];
    const peaks=["13,72","4,303","10,416","13,613","59,513"];
    for (const [index,table] of tables.entries()) {
      await choose("Тип балки",index);
      expect(container.querySelector("caption")!.textContent).toContain(`Таблица ${table}`);
      expect(container.querySelector("thead .beam-variant-selected")!.textContent).toBe("Вариант 6");
      expect(container.querySelectorAll(".beam-methodology tbody tr")).toHaveLength(table===9?7:4);
      await click("Загрузить схему и вариант");
      expect(container.querySelector("[role=status]")!.textContent).toContain("схема № 27 · вариант 6");
      await click("Рассчитать балку");
      expect(container.querySelector(".beam-results")!.textContent).toContain(`Максимум |M| = ${peaks[index]} кН·м`);
      expect(container.querySelectorAll(".beam-results .beam-sizing-table tbody tr")).toHaveLength(5);
    }
  } finally {
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("скачивает отчёт с актуальным расчётом и отменяет экспорт после изменения балки",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  let isCurrent:()=>boolean=()=>false;
  let finish:()=>void=()=>{};
  pdf.export.mockImplementation((report:HTMLElement, filename:string, current:()=>boolean)=>{
    expect(filename).toBe("RGR-beam.pdf");
    expect(report.querySelectorAll(".beam-report-graphics svg")).toHaveLength(3);
    expect(report.querySelectorAll(".beam-sizing-table tbody tr")).toHaveLength(5);
    expect(report.textContent).toContain("57,122");
    expect(report.textContent).toContain("Опасное сечение");
    isCurrent=current;
    return new Promise<void>(resolve=>{finish=resolve;});
  });
  try {
    await act(async()=>root.render(<App/>));
    await click("Балки");
    await selectMode(container,"si");
    await click("Рассчитать балку");
    await click("Скачать PDF");
    expect(pdf.export).toHaveBeenCalledOnce();
    expect(isCurrent()).toBe(true);
    await edit("Длина, м","11");
    expect(isCurrent()).toBe(false);
    expect(container.querySelector(".beam-report")).toBeNull();
    await act(async()=>finish());
    expect([...container.querySelectorAll("button")].some(b=>b.textContent==="Скачать PDF")).toBe(false);
  } finally {
    await act(async()=>root.unmount());
    container.remove();
    pdf.export.mockReset();
  }
});

it("показывает точные ординаты, отрицательную реакцию и общую проекцию без численных q и ℓ",async()=>{
  const container=document.createElement("div");document.body.append(container);
  const root=createRoot(container);
  try {
    await act(async()=>root.render(<App/>));
    await openSavedBeam({...sizingStudy,mode:"exact",input:studyBeam,q:8,ell:2});
    const mode=container.querySelector<HTMLSelectElement>(".beam-form select")!;
    expect(mode.value).toBe("exact");
    await edit("q, кН/м (необязательно)","");
    await edit("ℓ, м (необязательно)","");
    await click("Рассчитать балку");
    const results=container.querySelector(".beam-results")!;
    expect(results.textContent).toContain("(209/128)·qℓ²");
    expect(results.textContent).toContain("(−1/8)·qℓ");
    expect(results.querySelector('[data-reaction="B"]')?.getAttribute("data-direction")).toBe("down");
    const [scheme,q,m]=results.querySelectorAll("svg");
    expect(scheme!.textContent).toContain("2ℓ");
    expect(scheme!.querySelector("[data-maximum-dimension]")?.textContent).toBe("9ℓ/8");
    expect(q!.textContent).toContain("−15/8");
    expect(q!.textContent).toContain("1/8");
    expect(m!.textContent).toContain("5/8");
    expect(m!.textContent).toContain("13/8");
    expect(m!.textContent).toContain("209/128");
    expect(q!.querySelector('[data-projection="1.125"]')?.getAttribute("d")).toBe(m!.querySelector('[data-projection="1.125"]')?.getAttribute("d"));
    expect(results.textContent).not.toContain("Допускаемое напряжение");
    expect(container.querySelector(".beam-report")?.textContent).toContain("(209/128)·qℓ²");
    await edit("q, кН/м (необязательно)","8");
    await edit("ℓ, м (необязательно)","2");
    expect(results.textContent).toContain("(209/128)·qℓ²");
    expect(results.querySelector(".beam-graphics")?.textContent).not.toContain("кН");
    expect(results.querySelectorAll(".beam-sizing-table tbody tr")).toHaveLength(5);
    expect(container.querySelector(".beam-report .beam-sizing-report")).not.toBeNull();
    const toggle=[...container.querySelectorAll("label")].find(l=>l.textContent?.includes("Показать численную подстановку"))!.querySelector("input")!;
    await act(async()=>toggle.click());
    expect(results.textContent).toContain("Численная подстановка");
    expect(results.textContent).toContain("52,25 кН·м");
    expect(results.textContent).toContain("(209/128)·qℓ²");
    expect(container.querySelector(".beam-report")?.textContent).toContain("52,25 кН·м");
  } finally {
    await act(async()=>root.unmount());container.remove();
  }
});

it("рисует распределённые нагрузки к оси балки и моменты парой стрелок как в методичке",async()=>{
  const container=document.createElement("div");document.body.append(container);
  const root=createRoot(container);
  try {
    await act(async()=>root.render(<App/>));
    await click("Балки");
    const fields=container.querySelectorAll<HTMLSelectElement>(".beam-methodology select");
    async function choose(field:HTMLSelectElement,value:string) {
      await act(async()=>{field.value=value;field.dispatchEvent(new Event("change",{bubbles:true}));});
    }
    await choose(fields[0]!,"3");
    for(const [scheme,direction,rail,couple] of [
      ["0","down","146","clockwise"],["7","up","214","counterclockwise"]
    ]){
      await choose(fields[1]!,scheme!);
      await click("Загрузить схему и вариант");
      await click("Рассчитать балку");
      for(const selector of [".beam-results",".beam-report"]){
        const svg=container.querySelector(`${selector} svg`)!;
        const uniform=svg.querySelector(`[data-load-kind="uniform"][data-direction="${direction}"]`)!;
        expect(uniform.getAttribute("d")).toMatch(new RegExp(` ${rail}H.* ${rail}V180`));
        const moment=svg.querySelector(`[data-load-kind="couple"][data-direction="${couple}"]`)!;
        expect(moment.getAttribute("d")).toMatch(/H[\d.]+V228H/);
      }
    }
  } finally {
    await act(async()=>root.unmount());container.remove();
  }
});

it("на варианте 12 меняет подбор с допуском и экспортирует тот же результат",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  pdf.export.mockClear();
  pdf.export.mockResolvedValue(true);
  try {
    await act(async()=>root.render(<App/>));
    await openSavedBeam(sizingStudy);
    await click("Рассчитать балку");
    const visible=container.querySelector(".beam-results .beam-sizing-report")!;
    expect(visible.textContent).toContain("156,25 см³");
    expect(visible.textContent).toContain("№ 20а · ГОСТ 8240-72");
    expect(visible.textContent).toContain("Оптимальное сечение по Wₓ/A — швеллер № 20а");
    expect(container.querySelector(".beam-results [data-dangerous-range]")).not.toBeNull();
    await chooseTolerance("5");
    expect(visible.textContent).toContain("№ 20 · ГОСТ 8240-72");
    expect(visible.textContent).toContain("Оптимальное сечение по Wₓ/A — швеллер № 20 ·");
    expect(visible.querySelector(".beam-sizing-best")).toBeNull();
    expect(visible.textContent).toContain("В пределах допуска");
    expect(visible.textContent).not.toContain("Допустимо с учебным допуском");
    expect(visible.querySelectorAll("a.beam-source-link")).toHaveLength(2);
    await click("Применить сечение к балке");
    expect(visible.textContent).toContain("К балке применено");
    const report=container.querySelector(".beam-report .beam-sizing-report")!;
    expect(report.innerHTML).toBe(visible.innerHTML);
    await click("Скачать PDF");
    expect(pdf.export.mock.lastCall?.[0].querySelector(".beam-sizing-report").innerHTML).toBe(visible.innerHTML);
    await edit("Длина / ℓ","11");
    expect(container.querySelector(".beam-sizing-report")).toBeNull();
  } finally{
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("добавляет оба способа Верещагина в отчёт и убирает устаревшие результаты",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  pdf.export.mockClear();
  pdf.export.mockResolvedValue(true);
  try {
    await act(async()=>root.render(<App/>));
    await openSavedBeam(motionStudy);
    const visible=container.querySelector(".beam-results .virtual-work-report")!;
    expect(visible.textContent).toContain("1,807 мм");
    expect(visible.textContent).toContain("7,5 мм");
    expect([...visible.querySelectorAll(".motion-method")].map(s=>s.querySelectorAll("figure").length)).toEqual([4,4]);
    expect(visible.querySelector(".motion-method tbody")?.querySelectorAll("tr")).toHaveLength(8);
    const diagrams=[...visible.querySelectorAll('svg[aria-label^="Единичная эпюра"]')];
    expect(diagrams[0]?.querySelectorAll("[data-motion-callout]")).toHaveLength(8);
    for(const diagram of diagrams){
      const labels=[...diagram.querySelectorAll<SVGRectElement>("[data-motion-callout] rect")];
      expect(diagram.querySelectorAll("[data-motion-leader]")).toHaveLength(labels.length);
      const boxes=labels.map(r=>["x","y","width","height"].map(k=>Number(r.getAttribute(k))));
      expect(boxes.every(([x,y])=>x!>=0&&y!>210)).toBe(true);
      for(const [i,[x,y,w,h]] of boxes.entries()){
        expect(boxes.slice(i+1).some(([a,b,c,d])=>x!<a!+c!&&x!+w!>a!&&y!<b!+d!&&y!+h!>b!)).toBe(false);
      }
    }
    const layers=visible.querySelectorAll(".motion-method")[1]!;
    const legend=layers.querySelector<HTMLButtonElement>(".motion-layer-legend button")!;
    const highlights=()=>[...layers.querySelectorAll("[data-motion-highlight]")].map(e=>e.getAttribute("data-motion-highlight"));
    await act(async()=>legend.dispatchEvent(new MouseEvent("mouseover",{bubbles:true})));
    expect(highlights().length).toBeGreaterThan(1);
    expect(highlights().every(id=>id?.startsWith("ω1."))).toBe(true);
    expect(container.querySelector(".beam-report [data-motion-highlight]")).toBeNull();
    await act(async()=>legend.dispatchEvent(new MouseEvent("mouseout",{bubbles:true})));
    expect(highlights()).toEqual([]);
    await act(async()=>legend.focus());
    expect(highlights().length).toBeGreaterThan(1);
    await act(async()=>legend.blur());
    expect(highlights()).toEqual([]);
    const row=layers.querySelector("tbody tr")!;
    await act(async()=>row.dispatchEvent(new MouseEvent("mouseover",{bubbles:true})));
    expect(highlights()).toEqual(["ω1.1"]);
    await act(async()=>row.dispatchEvent(new MouseEvent("mouseout",{bubbles:true})));
    await click("Подобрать сечение с учётом прочности и жёсткости");
    expect(visible.textContent).toContain("Подбор по прочности с проверкой перемещения");
    await click("Скачать PDF");
    const exported=pdf.export.mock.lastCall?.[0].querySelector(".virtual-work-report");
    expect(exported?.querySelector(".motion-layer-legend")?.textContent).toBe(visible.querySelector(".motion-layer-legend")?.textContent);
    const reportText=(report:Element)=>{
      const copy=report.cloneNode(true) as Element;
      copy.querySelector(".motion-layer-legend")?.remove();
      return copy.textContent;
    };
    expect(reportText(exported!)).toBe(reportText(visible));
    await edit("Координата сечения x / ℓ","10");
    expect(container.querySelector(".virtual-work-report")).toBeNull();
    await click("Рассчитать перемещение");
    expect(container.querySelector(".beam-results .virtual-work-report")?.textContent).toContain("Опора запрещает выбранное перемещение");
  } finally{
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("обновляет M и обе ординаты σ при автоподборе и восстанавливает ручной M",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  try{
    await act(async()=>root.render(<App/>));
    await click("Двутавр");
    const [profile,mode]=container.querySelectorAll<HTMLSelectElement>(".i-beam-fields select");
    const select=async(field:HTMLSelectElement,value:string)=>act(async()=>{
      field.value=value;
      field.dispatchEvent(new Event("change",{bubbles:true}));
    });
    const ordinates=()=>Array.from(container.querySelectorAll("[data-stress-ordinate]"),node=>node.textContent).slice(0,3);
    await edit("Изгибающий момент M, кН·м","-12");
    await select(mode!,"auto");
    expect(ordinates()).toEqual(["+180","0","−180"]);
    expect(container.querySelector(".i-beam-report")?.textContent).toContain("M = 41,727 кН·м");
    await edit("Допускаемое [σ], МПа","205.5");
    expect(ordinates()).toEqual(["+205,5","0","−205,5"]);
    const moment=container.querySelector<HTMLInputElement>(".i-beam-fields input[readonly]")!;
    const before=moment.value;
    await select(profile!,"22а");
    expect(moment.value).not.toBe(before);
    expect(ordinates()).toEqual(["+205,5","0","−205,5"]);
    await select(mode!,"manual");
    expect(container.querySelector(".i-beam-report")?.textContent).toContain("M = −12 кН·м");
  }finally{
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("передаёт в двутавр расчётные экстремумы балки и экспортирует обновлённый профиль",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  pdf.export.mockClear();
  pdf.export.mockResolvedValue(true);
  try{
    await act(async()=>root.render(<App/>));
    await click("Двутавр");
    const control=container.querySelector(".i-beam-report")!;
    expect(control.textContent).toContain("181,853 МПа");
    expect(control.textContent).toContain("Q = 19,65 кН");
    const tauFormula="[τ] = (0,5…0,6) · [σ] = 0,5 · 180 = 90 МПа";
    expect(control.textContent).toContain(tauFormula);
    expect(control.textContent).not.toContain("|τmax| =");
    expect(control.textContent).not.toContain("Оптимальный k");
    const factorLabel="k";
    const input=control.querySelector(".i-beam-factor input")!;
    await edit(factorLabel,"0,");
    expect(control.querySelector(".i-beam-factor input")).toBe(input);
    expect(control.querySelector("[role=alert]")?.textContent).toContain("Введите k");
    await edit(factorLabel,"0,55");
    await edit("Допускаемое [σ], МПа","200");
    expect(control.textContent).toContain("0,55 · 200 = 110 МПа");
    expect(container.textContent).not.toContain("Перенапряжение по σ");
    await edit(factorLabel,"");
    await edit("Допускаемое [σ], МПа","180");
    expect(control.textContent).not.toContain("Ординаты эпюры вычислены через Iₓ");
    expect(control.textContent).toContain("τ = Q·S/(Iₓ·w)");
    expect([...control.querySelectorAll("svg text")].some(label=>label.textContent==="18,7")).toBe(true);
    expect(control.querySelector("svg")?.textContent).not.toContain("τmax =");
    expect(control.querySelectorAll("[data-tau-junction]")).toHaveLength(4);
    for (const symbol of ["τ₁","τ₂","τmax"]) expect(control.textContent).toContain(`${symbol} = (`);
    expect(Array.from(control.querySelectorAll("h3"),heading=>heading.textContent))
      .toEqual(["Нормальные напряжения","Касательные напряжения"]);
    const tolerance=[...container.querySelectorAll("label")].find(label=>label.firstChild?.textContent==="Допуск при подборе сечения")!.querySelector("select")!;
    expect(tolerance.value).toBe("0");
    expect(container.textContent).toContain("Перенапряжение по σ на 1,03%.");
    expect(Array.from(tolerance.options,option=>option.textContent)).toEqual(["Без допуска","+5%","+10%","+15%"]);
    await act(async()=>{tolerance.value="5";tolerance.dispatchEvent(new Event("change",{bubbles:true}));});
    expect(container.textContent).toContain("Перенапряжение по σ на 1,03%, в пределах допуска +5%.");
    expect(control.textContent).not.toContain("Проверка и вывод");
    expect(control.textContent).not.toContain("Сечение подходит по учебному допуску.");
    await click("Скачать PDF");
    expect(pdf.export.mock.lastCall?.[0].textContent).toContain(tauFormula);
    expect(pdf.export.mock.lastCall?.[0].textContent).not.toContain("Перенапряжение");
    expect(pdf.export.mock.lastCall?.[0].textContent).not.toContain("|τmax| =");
    expect(pdf.export.mock.lastCall?.[0].textContent).toBe(container.querySelector(".i-beam-sheet")!.textContent);

    expect(container.querySelector(".i-beam-fields select")?.querySelectorAll("option")).toHaveLength(23);
    await click("Вернуться в редактор");
    await openSavedBeam(sizingStudy);
    await click("Рассчитать балку");
    await click("Передать усилия в «Двутавр»");
    expect(container.querySelector(".i-beam-report")?.textContent).toContain("M = −28,125 кН·м, Q = 13,125 кН");
    expect(container.querySelector(".i-beam-report")?.textContent).toContain("Усилия из раздела «Балки»");
    const selector=container.querySelector<HTMLSelectElement>(".i-beam-fields select")!;
    await act(async()=>{selector.value="22а";selector.dispatchEvent(new Event("change",{bubbles:true}));});
    await click("Скачать PDF");
    expect(pdf.export.mock.lastCall?.[1]).toBe("Двутавр-22а.pdf");
    const report=pdf.export.mock.lastCall?.[0] as HTMLElement;
    expect(report.textContent).toContain("Двутавр № 22а");
    expect(report.querySelectorAll("[data-tau-junction]")).toHaveLength(4);
  } finally{
    await act(async()=>root.unmount());
    container.remove();
  }
});

it("показывает редактор до расчёта, возвращает рабочую схему и перечитывает исходный вариант",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  try {
    await act(async()=>root.render(<App/>));
    await click("Балки");
    await click("Загрузить схему и вариант");
    const editor=container.querySelector(".beam-scheme-editor")!;
    const elementCount=editor.querySelectorAll('svg [role="button"]').length;
    const supportCount=editor.querySelectorAll('[aria-label^="Опора "]').length;
    expect(elementCount).toBeGreaterThan(0);
    expect(supportCount).toBeGreaterThan(1);
    const support=editor.querySelector('[aria-label="Опора 1"]')!;
    await act(async()=>support.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true})));
    await click("Удалить выбранное");
    expect(container.querySelector(".beam-scheme-editor")?.querySelectorAll('[aria-label^="Опора "]')).toHaveLength(supportCount-1);
    expect(container.textContent).toContain("Копия · ");
    await click("Создать балку с нуля");
    expect(container.querySelectorAll("[data-beam-field]")).toHaveLength(0);
    await click("Вернуть предыдущую схему");
    expect(container.querySelectorAll("[data-beam-field]")).toHaveLength(elementCount-1);
    await click("Загрузить схему и вариант");
    expect(container.querySelector(".beam-scheme-editor")?.querySelectorAll('[aria-label^="Опора "]')).toHaveLength(supportCount);
    await click("Рассчитать балку");
    expect(container.querySelector(".beam-results")).not.toBeNull();
  } finally{
    await act(async()=>root.unmount());
    container.remove();
  }
});
