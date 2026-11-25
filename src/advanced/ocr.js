import {createWorker,OEM} from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';

function canvasFor(width,height) {
  const scale=Math.min(1,1800/Math.max(width,height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(width*scale));
  canvas.height=Math.max(1,Math.round(height*scale));
  return {canvas,scale};
}

async function scanPdf(file,worker,onProgress) {
  const {openPdf}=await import('../preview/pdf-text.js');
  const task=openPdf(file);
  try {
    const source=await task.promise;
    const pages=[];
    const count=Math.min(source.numPages,3);
    for(let number=1;number<=count;number++) {
      onProgress(Math.floor((number-1)*100/count));
      const page=await source.getPage(number);
      const dimensions=page.getViewport({scale:1.6});
      const {canvas,scale}=canvasFor(dimensions.width,dimensions.height);
      await page.render({canvas,viewport:page.getViewport({scale:1.6*scale})}).promise;
      const result=await worker.recognize(canvas);
      if(result.data.text.trim())pages.push('[Halaman '+number+']\n'+result.data.text.trim());
      canvas.width=0;
      canvas.height=0;
      page.cleanup();
    }
    return pages.join('\n\n').slice(0,12000);
  } finally {await task.destroy();}
}

export async function readScan(file,onProgress,{signal}={}) {
  signal?.throwIfAborted();
  const assets=new URL('/ocr/',location.origin).href;
  const worker=await createWorker(['ind','eng'],OEM.LSTM_ONLY,{
    workerPath,langPath:assets,corePath:assets,workerBlobURL:false,cacheMethod:'none',
    logger:message=>{
      if(file.type!=='application/pdf'&&message.status==='recognizing text')onProgress(Math.floor(message.progress*100));
    },
    errorHandler:()=>{},
  });
  let cancel;
  const interrupted=signal&&new Promise((_,reject)=>{
    cancel=()=>reject(signal.reason);
    signal.addEventListener('abort',cancel,{once:true});
  });
  async function recognize() {
    if(file.type==='application/pdf')return scanPdf(file,worker,onProgress);
    const bytes=Uint8Array.from(atob(file.bytes),char=>char.charCodeAt(0));
    const image=await createImageBitmap(new Blob([bytes],{type:file.type}));
    try {
      const {canvas}=canvasFor(image.width,image.height);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const result=await worker.recognize(canvas);
      return result.data.text.trim().slice(0,12000);
    } finally {image.close();}
  }
  try {
    signal?.throwIfAborted();
    return await (interrupted?Promise.race([recognize(),interrupted]):recognize());
  } finally {
    if(cancel)signal.removeEventListener('abort',cancel);
    await worker.terminate();
  }
}
