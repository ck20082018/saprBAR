// @vitest-environment jsdom
import {act} from "react";
import {createRoot} from "react-dom/client";
import {expect, it, vi} from "vitest";
import App from "../App";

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

it("открывает балки из редактора, рассчитывает, проверяет прочность и скрывает устаревшие эпюры",async()=>{
  const container=document.createElement("div");
  document.body.append(container);
  const root=createRoot(container);
  try {
    await act(async()=>root.render(<App/>));
    const title=document.querySelector<HTMLInputElement>(".project-title")!.value;
    await click("Балки");
    await selectMode(container,"si");
    await click("Рассчитать балку");
    expect(document.querySelector(".beam-results")!.textContent).toContain("57,122");
    expect(document.querySelectorAll(".beam-results .beam-graphics svg")).toHaveLength(3);
    const strengthLabel="Момент сопротивления W, см³ (необязательно)";
    await edit(strengthLabel,"308");
    expect(document.querySelector(".beam-results")!.textContent).toContain("Условие не выполнено");
    await chooseTolerance("custom");
    await edit("Допуск превышения, %","5");
    expect(document.querySelector(".beam-results")!.textContent).toContain("Условие выполнено");
    await edit("Длина, м","11");
    expect(document.querySelector(".beam-results")).toBeNull();
    await click("Вернуться в редактор");
    expect(document.querySelector<HTMLInputElement>(".project-title")!.value).toBe(title);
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
    await click("Балки");
    const mode=container.querySelector<HTMLSelectElement>(".beam-form select")!;
    expect(mode.value).toBe("exact");
    await click("Учебный пример с максимумом 209/128");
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
    await click("Балки");
    await click("Загрузить вариант № 12 с подбором");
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
