import {getDocument, GlobalWorkerOptions} from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc=worker;

function linesFrom(items) {
  let current='', baseline;
  const result=[];
  function flush() {
    if(current.trim())result.push(current.trim());
    current='';
  }
  for(const item of items) {
    if(typeof item.str!=='string')continue;
    const y=item.transform?.[5];
    if(current&&typeof y==='number'&&typeof baseline==='number'&&Math.abs(y-baseline)>3)flush();
    current += (current&&!current.endsWith(' ')?' ':'')+item.str;
    baseline=y;
    if(item.hasEOL)flush();
  }
  flush();
  return result;
}

export async function extractPdfText(file) {
  const bytes=Uint8Array.from(atob(file.bytes),char=>char.charCodeAt(0));
  const task=getDocument({data:bytes,disableFontFace:true,useWorkerFetch:false,useWasm:false});
  try {
    const document=await task.promise;
    const content=[];
    for(let index=1;index<=Math.min(document.numPages,8);index++) {
      const page=await document.getPage(index);
      const {items}=await page.getTextContent();
      const lines=linesFrom(items);
      if(lines.length)content.push('[Halaman '+index+']\n'+lines.join('\n'));
    }
    return content.join('\n\n').slice(0,12000);
  } finally {
    await task.destroy();
  }
}
