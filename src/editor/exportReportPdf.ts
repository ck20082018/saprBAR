/** Generate the report itself, bypassing browser print headers (page title and URL). */
export async function exportReportPdf(source:HTMLElement,filename:string,isCurrent:()=>boolean=()=>true,alignPagePixels=false):Promise<boolean> {
  if(!isCurrent())return false;
  const {default:html2pdf}=await import('html2pdf.js');
  if(!isCurrent())return false;
  const clone=source.cloneNode(true) as HTMLElement;
  // Keep the PDF page breaker and the raster crop on the same pixel grid for long reports.
  // A4 rounded to CSS pixels with 76 px (about 20 mm) margins leaves 642 × 971 px.
  const width=alignPagePixels?'642px':'170mm';
  clone.style.width=width;clone.style.maxWidth=width;clone.style.padding='0';clone.style.margin='0';
  clone.style.fontSize=clone.classList.contains('rgr-short')?'11pt':'12pt';
  const title=clone.querySelector<HTMLElement>('.rgr-title-page');
  if(title){title.style.minHeight='240mm';title.style.breakAfter='page';}
  const stage=document.createElement('div');stage.className='rgr-pdf-stage';stage.setAttribute('aria-hidden','true');
  stage.style.cssText='position:fixed;left:-10000px;top:0;background:white;pointer-events:none';stage.style.width=width;
  stage.append(clone);document.body.append(stage);
  try {
    await document.fonts?.ready;
    if(!isCurrent())return false;
    const settings={
      filename,margin:alignPagePixels?76:20,
      image:{type:'jpeg' as const,quality:.98},
      html2canvas:{scale:2,backgroundColor:'#ffffff',windowWidth:1200,scrollX:0,scrollY:0},
      jsPDF:alignPagePixels
        ?{unit:'px',format:[794,1123] as [number,number],hotfixes:['px_scaling'],orientation:'portrait' as const}
        :{unit:'mm',format:'a4',orientation:'portrait' as const},
      pagebreak:{mode:['css','legacy'],avoid:['p','tr','svg','h2','h3']}
    };
    const worker=html2pdf().set(settings).from(clone);
    await worker.toPdf();
    if(!isCurrent())return false;
    await worker.save();
    return true;
  } finally { stage.remove(); }
}
