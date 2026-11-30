import {useEffect,useRef,useState} from 'react';
import {ArrowRight,FileText} from 'lucide-react';
import {evidenceFile} from '../../domain/preview/records.js';
import {useCopy} from '../i18n.jsx';

const fileTypes={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',txt:'text/plain'};

export function useDocumentTask(owner) {
  const [task,setTask]=useState(null);
  const running=useRef(null);
  useEffect(()=>()=>running.current?.abort(),[owner]);

  function clear() {
    running.current?.abort();
    running.current=null;
    setTask(null);
  }

  async function read(item,route) {
    if(!owner||!item)return;
    clear();
    const control=new AbortController();
    running.current=control;
    const set=values=>{
      if(!control.signal.aborted)setTask(previous=>({...previous,...values,owner,route,name:item.name}));
    };
    set({status:'reading',file:null,source:'',progress:null,message:null});
    try {
      const type=item.type||fileTypes[item.name.split('.').at(-1)?.toLowerCase()];
      if(!(item.size>0)||item.size>1_000_000||!Object.values(fileTypes).includes(type))
        throw new RangeError('Pilih PDF, JPG, PNG, atau TXT maksimal 1 MB.');
      const bytes=new Uint8Array(await item.arrayBuffer());
      let binary='';
      for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
      const file=evidenceFile({name:item.name.slice(0,100),type,bytes:btoa(binary)},1_000_000);
      set({file});
      let source=type==='text/plain'?new TextDecoder().decode(bytes).slice(0,12000):'';
      if(type==='application/pdf') {
        const {extractPdfText}=await import('../preview/pdf-text.js');
        source=await extractPdfText(file,ratio=>set({progress:Math.round(ratio*25)}));
      }
      if(!source.trim()&&type!=='text/plain') {
        const {readScan}=await import('./ocr.js');
        const start=type==='application/pdf'?25:0;
        source=await readScan(file,p=>set({progress:Math.round(start+p*(100-start)/100)}),{signal:control.signal});
      }
      if(!source.trim()) {
        set({status:'error',message:'Teks penawaran belum terbaca. Isi angka dari dokumen secara manual.'});
      } else set({status:'ready',progress:100,source});
    } catch(error) {
      set({status:'error',message:error instanceof RangeError?error.message:'Teks penawaran belum terbaca. Isi angka dari dokumen secara manual.'});
    } finally {
      if(running.current===control)running.current=null;
    }
  }
  return {task:task?.owner===owner?task:null,read,clear};
}

export function DocumentStatus({task,link=false}) {
  const {t}=useCopy();
  if(!task)return null;
  const title=task.status==='reading'?'Membaca dokumen…':task.status==='ready'?'Dokumen siap ditinjau':'Dokumen perlu diperiksa';
  return <div className="document-status">
    <FileText size={20} aria-hidden="true"/>
    <div>
      <strong role="status">{t(title)}</strong><small>{task.name}</small>
      {task.status==='reading'&&<progress aria-label={t('Progres pembacaan teks')} max={100} value={task.progress??undefined}/>}
    </div>
    {link&&<a className="action-link" href={task.route}>{t('Kembali ke dokumen')} <ArrowRight size={16} aria-hidden="true"/></a>}
  </div>;
}
