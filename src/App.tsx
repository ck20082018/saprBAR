import {RolledSectionInspector} from "./beams/BeamSizing";
import {findProfile,type RolledProfile} from "./beams/profileCatalog";
import {TorsionWorkspace} from "./torsion/TorsionWorkspace";
import {BeamWorkspace} from "./beams/BeamWorkspace";
import {IBeamWorkspace} from "./iBeam/IBeamWorkspace";
import type {IBeamTransfer} from "./iBeam/iBeamStress";
import {SectionCalculator} from "./sections/SectionCalculator";
import {assertSectionGeometry} from "./sections/calculate";
import type {SectionGeometry} from "./sections/types";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { parseProjectJson, ProjectFormatError, serializeProject, validateProject, type Project } from "./model";
import { analyzeProject, type AnalysisResult } from "./solver";
import { PropertiesPanel } from "./editor/PropertiesPanel";
import { ResultsPanel } from "./editor/ResultsPanel";
import { SchemeCanvas, type EditorTool, type ResultLayer } from "./editor/SchemeCanvas";
import { createEmptyProject, downloadProject, finalizeEmptyProject, nextNumber, removeSelection, type Selection } from "./editor/projectActions";
import { useProjectHistory } from "./editor/useProjectHistory";
import { LegacyImportDialog } from "./legacy/LegacyImportDialog";
import { taskFromProject } from "./editor/axialTask";
import { AxialTaskDialog, TaskSketch } from "./editor/AxialTaskDialog";
import { RgrReportDialog } from "./editor/RgrReportDialog";
import { initialRgrOptions } from "./editor/axialReport";
import { PrintReport } from "./editor/PrintReport";
import "./styles.css";
import {NumberFormatProvider, PrecisionSelect} from "./display/NumberFormat";

function assignSection(project:Project,section:Project["model"]["sections"][number],elementId?:string){
  const sections=project.model.sections;
  const index=sections.findIndex(item=>item.id===section.id);
  if(index>=0)sections[index]=section;
  else sections.push(section);
  const member=project.model.elements.find(item=>item.id===elementId);
  if(member)member.sectionId=section.id;
  return project;
}

export default function App() {
  const [initialProject]=useState(()=>finalizeEmptyProject(createEmptyProject()));
  const history=useProjectHistory(initialProject); const {project}=history;
  const [projectOpen,setProjectOpen]=useState(false);
  const [selection,setSelection]=useState<Selection>(null); const [tool,setTool]=useState<EditorTool>("select"); const [snap,setSnap]=useState(true); const [gridStep,setGridStep]=useState(0.5); const [elementStart,setElementStart]=useState<string|null>(null);
  const [analysis,setAnalysis]=useState<AnalysisResult|null>(null); const [stale,setStale]=useState(false); const [resultLayer,setResultLayer]=useState<ResultLayer>("none"); const [deformationScale,setDeformationScale]=useState(100); const [message,setMessage]=useState("");
  const [decimalPlaces,setDecimalPlaces]=useState(3);
  const [torsionOpen,setTorsionOpen]=useState(false);
  const [beamsOpen,setBeamsOpen]=useState(false);
  const [iBeamOpen,setIBeamOpen]=useState(false);
  const [iBeamLoads,setIBeamLoads]=useState<IBeamTransfer>();
  const [sectionsOpen,setSectionsOpen]=useState(false);
  const [tableSection,setTableSection]=useState<RolledProfile|null>(null);
  const [sectionDraft,setSectionDraft]=useState<SectionGeometry|null>(null);
  const [sectionEditAngle,setSectionEditAngle]=useState(0);
  const [sectionEditId,setSectionEditId]=useState<string|null>(null);
  const [sectionPrint,setSectionPrint]=useState<ReactNode|null>(null);
  const [taskDialog,setTaskDialog]=useState(false);
  const [taskCriteria,setTaskCriteria]=useState<{id:string;tensionMPa:string;compressionMPa:string}|null>(null);
  const [legacyDialog,setLegacyDialog]=useState(false);
  const [exportSource,setExportSource]=useState<{project:Project;normalLimits?:{tensionMPa:number|null;compressionMPa:number|null}}>();
  const openBeamExport=(beam:Project)=>{
    const limit=beam.beamStudy?.settings.allowable;
    setExportSource(limit===undefined?{project:beam}:{project:beam,normalLimits:{tensionMPa:limit/1e6,compressionMPa:limit/1e6}});
  };
  const selectedMemberId=selection?.kind==="element"?selection.id:undefined;
  const [rgrDialog,setRgrDialog]=useState(false);
  const [rgrMode,setRgrMode]=useState(false);
  const [rgrOptions,setRgrOptions]=useState(()=>initialRgrOptions(project));
  useEffect(()=>{setRgrOptions({...initialRgrOptions(project),...(taskCriteria?.id===project.metadata.id?{tensionMPa:taskCriteria.tensionMPa,compressionMPa:taskCriteria.compressionMPa}:{})});setRgrDialog(false);setRgrMode(false);},[project.metadata.id,taskCriteria]);
  const fileInput=useRef<HTMLInputElement>(null); const validation=useMemo(()=>validateProject(project),[project]); const freshResult=analysis?.ok&&!stale?analysis:null;
  const currentTask=useMemo(()=>taskFromProject(project),[project]);
  const legacyBlockers=project.legacyImport?.calculationBlockedReasons??[];
  const commit=(update:(project:Project)=>Project)=>{setSectionPrint(null);history.commit(update);if(analysis)setStale(true);};
  const historyChange=(action:()=>void)=>{setSectionPrint(null);action();if(analysis)setStale(true);};

  useEffect(()=>{const keyboard=(event:KeyboardEvent)=>{const target=event.target as HTMLElement;if(!projectOpen||taskDialog||legacyDialog||exportSource||rgrDialog||sectionsOpen||beamsOpen||torsionOpen||iBeamOpen)return;if(["INPUT","SELECT","TEXTAREA"].includes(target.tagName))return;if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="z"){event.preventDefault();historyChange(event.shiftKey?history.redo:history.undo);}else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="y"){event.preventDefault();historyChange(history.redo);}else if((event.key==="Delete"||event.key==="Backspace")&&selection){event.preventDefault();commit((next)=>removeSelection(next,selection));setSelection(null);}else if(event.key==="Escape"){setElementStart(null);setTool("select");}};window.addEventListener("keydown",keyboard);return()=>window.removeEventListener("keydown",keyboard);});
  const openSections=()=>{
    const member=selection?.kind==='element'?project.model.elements.find(e=>e.id===selection.id):null;
    const section=member?project.model.sections.find(s=>s.id===member.sectionId):null;
    const profile=section&&project.beamStudy?findProfile(project.beamStudy.selected):undefined;
    setTableSection(profile&&section?.area===profile.area&&section.inertiaZ===profile.ix?profile:null);
    if(section?.calculator){setSectionDraft(section.calculator.geometry);setSectionEditId(section.id);setSectionEditAngle(section.calculator.axisAngle);}else {setSectionEditId(null);setSectionEditAngle(0);}
    setSectionPrint(null);setSectionsOpen(true);
  };
  const loadFile=async(event:ChangeEvent<HTMLInputElement>)=>{
    const file=event.target.files?.[0];event.target.value="";if(!file)return;
    try {
      const source=await file.text();
      let data;
      try {data=JSON.parse(source);}catch {throw new Error("Некорректный JSON.");}
      if(data?.format==="saprbar-section") {
        if(data.version!==1)throw new Error("Неподдерживаемая версия файла сечения.");
        assertSectionGeometry(data.geometry);
        setTableSection(null);setSectionDraft(data.geometry);setSectionEditId(null);setSectionEditAngle(0);
        setSectionPrint(null);setSectionsOpen(true);
        setMessage(`Открыто сечение «${data.geometry.name}». Нажмите «Рассчитать сечение».`);
        return;
      }
      const loaded=parseProjectJson(source);
      history.replace(loaded);setProjectOpen(true);setSelection(null);setAnalysis(null);setStale(false);
      setMessage(`Открыт проект «${loaded.metadata.title}».`);
    } catch(cause) {
      const detail=cause instanceof ProjectFormatError?[cause.message,...cause.diagnostics.map((d)=>d.message)].join(" "):cause instanceof Error?cause.message:"Неизвестная ошибка.";
      setMessage(`Файл не открыт: ${detail}`);
    }
  };
  const save=()=>{try{downloadProject(project);setMessage("Проект сохранён в JSON.");}catch(cause){setMessage(cause instanceof ProjectFormatError?`${cause.message} ${cause.diagnostics.map((d)=>d.message).join(" ")}`:"Сохранение не выполнено.");}};
  const calculate=()=>{if(legacyBlockers.length){setMessage(`Расчёт заблокирован импортом: ${legacyBlockers.join(" ")}`);return;}const result=analyzeProject(project);setAnalysis(result);setStale(false);setResultLayer(result.ok?"axial":"none");setMessage(result.ok?`Расчёт выполнен: ${result.solverVersion}.`:`Расчёт остановлен: ${result.diagnostics.map((d)=>d.message).join(" ")}`);};
  const chooseTool=(next:EditorTool)=>{setTool(next);if(next!=="element")setElementStart(null);};
  const createNode=(x:number,y:number)=>{const id=crypto.randomUUID();commit((next)=>{next.model.nodes.push({id,number:nextNumber(next.model.nodes),x,y});return next;});setSelection({kind:"node",id});setTool("select");setMessage(`Создан узел (${x}; ${y}) м.`);};
  const createElement=(nodeId:string)=>{if(!elementStart){setElementStart(nodeId);setMessage("Выберите конечный узел стержня.");return;}if(elementStart===nodeId){setMessage("Начало и конец стержня должны различаться.");return;}const id=crypto.randomUUID();commit((next)=>{next.model.elements.push({id,number:nextNumber(next.model.elements),nodeI:elementStart,nodeJ:nodeId,materialId:next.model.materials[0]!.id,sectionId:next.model.sections[0]!.id,releases:{rotationI:false,rotationJ:false}});return next;});setElementStart(null);setSelection({kind:"element",id});setMessage("Стержень создан. Можно выбрать начало следующего.");};
  const deleteSelected=()=>{if(!selection)return;commit((next)=>removeSelection(next,selection));setSelection(null);setMessage("Объект удалён вместе с зависимыми нагрузками.");};

  return <NumberFormatProvider places={decimalPlaces}><main className="app-shell">
    <BeamWorkspace key={project.metadata.id} active={beamsOpen} saved={project.beamStudy} onPrecision={setDecimalPlaces} onLegacyExport={openBeamExport}
      onIBeam={loads=>{setIBeamLoads(loads);setBeamsOpen(false);setIBeamOpen(true);}}
      onClose={()=>setBeamsOpen(false)} onOpenProject={beam=>{
        const result=analyzeProject(beam);
        if(projectOpen)history.commit(()=>beam);
        else history.replace(beam);
        setProjectOpen(true);
        setAnalysis(result);setStale(false);setSelection(null);
        setResultLayer(result.ok?"moment":"none");setBeamsOpen(false);
        setMessage(result.ok?"Балка и принятое сечение перенесены в отдельный проект. Расчёт обновлён.":
          `Проект балки открыт. Расчёт: ${result.diagnostics.map(item=>item.message).join(" ")}`);
      }}/>
    <TorsionWorkspace active={torsionOpen} onClose={()=>setTorsionOpen(false)}/>
    {iBeamOpen&&<IBeamWorkspace initialLoads={iBeamLoads} onLegacyExport={openBeamExport} onClose={()=>setIBeamOpen(false)}/>}
    {!beamsOpen&&!torsionOpen&&!iBeamOpen&&<>
    <header className="app-header">
      <h1 className="app-brand">SAPR-BAR Web</h1>
      <nav className="home-actions" aria-label="Разделы SAPR-BAR Web">
        <button onClick={()=>setTaskDialog(true)}>Ступенчатый стержень</button>
        <button onClick={()=>setBeamsOpen(true)}>Балки</button>
        <button onClick={()=>{setIBeamLoads(undefined);setIBeamOpen(true);}}>Двутавр</button>
        <button onClick={()=>setTorsionOpen(true)}>Кручение</button>
        <button onClick={openSections}>Сечения</button>
        <button onClick={()=>setLegacyDialog(true)}>Редактор CN/LD/MD</button>
        <button onClick={()=>fileInput.current?.click()}>Открыть JSON</button>
      </nav>
      <input ref={fileInput} hidden type="file" accept=".json,.saprbar.json,application/json" onChange={loadFile}/>
      {projectOpen&&<div className="project-header">
        <input className="project-title" value={project.metadata.title} aria-label="Название проекта" onChange={(e)=>commit((next)=>{next.metadata.title=e.target.value;return next;})}/>
        <div className="file-actions">
          <button onClick={save} disabled={!validation.valid}>Сохранить JSON</button>
          <button onClick={()=>{setSectionPrint(null);setRgrMode(false);requestAnimationFrame(()=>window.print());}}>Печать</button>
          <button disabled={!freshResult} onClick={()=>setRgrDialog(true)}>Отчёт РГР</button>
          <button className="primary" onClick={calculate} disabled={!validation.valid||legacyBlockers.length>0} title={legacyBlockers.join("\n")}>Рассчитать</button>
        </div>
      </div>}
    </header>
    {(message||stale)&&<div className="message" aria-live="polite">{message}{stale&&<strong> Предыдущие результаты неактуальны.</strong>}</div>}
    {projectOpen&&<>
    <nav className="toolbar" aria-label="Инструменты редактора"><PrecisionSelect value={decimalPlaces} onChange={setDecimalPlaces}/>{(["select","node","element","pan"] as EditorTool[]).map((item)=><button key={item} className={tool===item?"active":""} onClick={()=>chooseTool(item)}>{{select:"Выбор",node:"Узел",element:"Стержень",pan:"Панорама"}[item]}</button>)}<span className="separator"/><button onClick={()=>historyChange(history.undo)} disabled={!history.canUndo}>↶ Отменить</button><button onClick={()=>historyChange(history.redo)} disabled={!history.canRedo}>↷ Повторить</button><button onClick={deleteSelected} disabled={!selection}>Удалить</button><span className="separator"/><label className="inline-check"><input type="checkbox" checked={snap} onChange={(e)=>setSnap(e.target.checked)}/> Привязка</label><label className="grid-input">Сетка, м <input type="number" min="0.01" step="0.1" value={gridStep} onChange={(e)=>setGridStep(Math.max(0.01,e.target.valueAsNumber||0.5))}/></label>{elementStart&&<span className="tool-hint">Начало выбрано — укажите конец</span>}</nav>
    {currentTask&&<section className="panel" style={{marginTop:12,padding:12}}><div className="panel-title"><h2>Учебная схема ступенчатого стержня</h2><button onClick={()=>setTaskDialog(true)}>Изменить таблицу</button></div><TaskSketch task={currentTask}/></section>}
    <div className="workspace"><section className="canvas-panel panel"><SchemeCanvas project={project} selection={selection} tool={tool} snap={snap} gridStep={gridStep} elementStart={elementStart} result={freshResult} resultLayer={resultLayer} deformationScale={deformationScale} onResultLayer={setResultLayer} onSelect={setSelection} onCreateNode={createNode} onCreateElement={createElement} onMoveNode={(id,x,y)=>commit((next)=>{const node=next.model.nodes.find((item)=>item.id===id)!;node.x=x;node.y=y;return next;})}/></section><PropertiesPanel project={project} selection={selection} onCommit={commit} onEditSection={openSections}/></div>
    {!validation.valid&&<section className="validation panel"><div className="panel-title"><h2>Ошибки модели</h2><span>{validation.diagnostics.filter((d)=>d.severity==="error").length}</span></div><ul>{validation.diagnostics.map((item,index)=><li key={index} className={item.severity}><code>{item.path}</code> — {item.message}</li>)}</ul></section>}
    {legacyBlockers.length>0&&<section className="validation panel blocked"><div className="panel-title"><h2>Расчёт импортированной задачи заблокирован</h2><span>{legacyBlockers.length}</span></div><ul>{legacyBlockers.map((item,index)=><li key={index}>{item}</li>)}</ul></section>}
    <ResultsPanel project={project} analysis={analysis} stale={stale} layer={resultLayer} deformationScale={deformationScale} onLayer={setResultLayer} onDeformationScale={(value)=>setDeformationScale(Number.isFinite(value)?Math.max(0,value):100)}/>
    </>}
    {sectionPrint?<div className="print-report">{sectionPrint}</div>:projectOpen&&<PrintReport project={project} analysis={analysis} stale={stale} rgrOptions={rgrMode?rgrOptions:undefined}/>}
    {rgrDialog&&analysis?.ok&&<RgrReportDialog project={project} analysis={analysis} stale={stale} options={rgrOptions} precision={decimalPlaces} onPrecision={setDecimalPlaces} onOptions={setRgrOptions} onClose={()=>setRgrDialog(false)} onPrint={()=>{setSectionPrint(null);setRgrMode(true);requestAnimationFrame(()=>window.print());}}/>}
    {sectionsOpen&&tableSection&&<RolledSectionInspector profile={tableSection} onLegacyExport={()=>setExportSource({project:structuredClone(project)})} onClose={()=>{setSectionsOpen(false);setTableSection(null);}}/>}
    {sectionsOpen&&!tableSection&&<SectionCalculator initial={sectionDraft} initialAxisAngle={sectionEditAngle} sectionId={sectionEditId} onReportChange={()=>setSectionPrint(null)} onClose={()=>{setSectionsOpen(false);setSectionPrint(null);}} onDraft={g=>{setSectionDraft(g);setSectionPrint(null);}} onLegacyExport={selectedMemberId?section=>setExportSource({project:assignSection(structuredClone(project),section,selectedMemberId)}):undefined} onUse={section=>{setProjectOpen(true);commit(next=>assignSection(next,section,selectedMemberId));setMessage("Геометрия сечения сохранена в проекте. Пересчитайте стержни.");}} onPrint={report=>{setSectionPrint(report);requestAnimationFrame(()=>window.print());}}/>}
    {taskDialog&&<AxialTaskDialog initialTask={currentTask} onLegacyExport={(model,normalLimits)=>setExportSource({project:model,normalLimits})} onClose={()=>setTaskDialog(false)} onApply={(loaded,criteria)=>{history.replace(loaded);setProjectOpen(true);setTaskCriteria({id:loaded.metadata.id,...criteria});setSelection(null);setAnalysis(null);setStale(false);setTaskDialog(false);setMessage("Задание перенесено из таблицы. Проверьте схему и нажмите «Рассчитать».");}}/>}
    {legacyDialog&&<LegacyImportDialog onSaveExportSettings={projectOpen?settings=>history.commit(next=>{next.legacyExport=settings;return next;}):undefined} project={projectOpen?project:undefined} initialFiles={project.legacyImport?{CN:{name:project.legacyImport.cnFile,text:project.legacyImport.originalFiles.cn},LD:{name:project.legacyImport.ldFile,text:project.legacyImport.originalFiles.ld},MD:{name:project.legacyImport.mdFile,text:project.legacyImport.originalFiles.md}}:undefined} initialVariant={project.legacyImport?.variant} initialUnitSystem={project.legacyImport?.unitSystem} onClose={()=>setLegacyDialog(false)} onApply={(loaded)=>{history.replace(loaded);setProjectOpen(true);setSelection(null);setAnalysis(null);setStale(false);setLegacyDialog(false);setMessage(loaded.legacyImport?.calculationBlockedReasons.length?"Модель импортирована. Расчёт заблокирован из-за неподдерживаемых данных — см. список ниже.":"Модель импортирована по документированной структуре. Совместимость с оригинальным SAPR-BAR не проверена.");}}/>}
    </>}
    {exportSource&&<LegacyImportDialog project={exportSource.project} normalLimits={exportSource.normalLimits} initialUnitSystem="SI"
      exportOnly onClose={()=>setExportSource(undefined)}/>}
  </main></NumberFormatProvider>;
}
