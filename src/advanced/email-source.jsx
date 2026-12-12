import {useId,useRef,useState} from 'react';
import {ImageUp} from 'lucide-react';
import {useCopy} from '../i18n.jsx';
import {TextArea} from '../preview/shared.jsx';

const imageTypes=['image/png','image/jpeg','image/webp'];

async function base64(file) {
  const bytes=new Uint8Array(await file.arrayBuffer());
  let binary='';
  for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return btoa(binary);
}

// The text of one bank email, pasted as text or taken from a screenshot. The screenshot is read on this device and
// only its text goes to Coinoy; `onText` receives it so the caller can read it at once.
export function EmailSource({value,onChange,onText,busy=false,label='Isi email'}) {
  const {t}=useCopy();
  const input=useRef(null);
  const hint=useId();
  const [progress,setProgress]=useState(null);
  const [error,setError]=useState('');
  async function read(file) {
    if(!file)return;
    if(!imageTypes.includes(file.type)||file.size>8_000_000){setError(t('Pilih screenshot PNG, JPG, atau WebP maksimal 8 MB.'));return;}
    setError('');setProgress(0);
    try {
      const {readScan}=await import('./ocr.js');
      const text=(await readScan({type:file.type,bytes:await base64(file)},setProgress)).trim();
      if(!text){setError(t('Tulisan di screenshot belum terbaca. Coba screenshot yang lebih jelas, atau tempel teks emailnya.'));return;}
      onChange(text);
      onText?.(text);
    } catch {
      setError(t('Tulisan di screenshot belum terbaca. Coba screenshot yang lebih jelas, atau tempel teks emailnya.'));
    } finally {setProgress(null);}
  }
  const image=items=>[...(items??[])].find(item=>item.kind==='file'&&imageTypes.includes(item.type))?.getAsFile();
  const reading=progress!==null;
  return <div className="bca-email-source" aria-describedby={hint}
    onDragOver={event=>{if(image(event.dataTransfer?.items))event.preventDefault();}}
    onDrop={event=>{const file=image(event.dataTransfer?.items);if(file){event.preventDefault();void read(file);}}}
    onPaste={event=>{const file=image(event.clipboardData?.items);if(file){event.preventDefault();void read(file);}}}>
    <div className="bca-email-drop">
      <button type="button" className="btn secondary" disabled={busy||reading} onClick={()=>input.current?.click()}>
        <ImageUp size={16} aria-hidden="true"/>{t(reading?'Membaca screenshot… {n}%':'Pilih screenshot email',{n:progress??0})}
      </button>
      <small id={hint}>{t('Atau seret screenshot ke sini, atau tempel teks emailnya di bawah. Gambarnya dibaca di perangkat ini dan tidak disimpan.')}</small>
      <input ref={input} type="file" accept={imageTypes.join(',')} hidden
        onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void read(file);}}/>
    </div>
    {error&&<p className="bca-email-error" role="alert">{error}</p>}
    <TextArea label={label} value={value} onChange={onChange} rows={6} maxLength={20000} placeholder="Tempel isi email di sini"/>
  </div>;
}
