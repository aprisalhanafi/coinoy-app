import { Component } from 'react';
import { House, RotateCw } from 'lucide-react';
import { useCopy } from './i18n.jsx';
import { track } from './usage.js';

// A render error in one page must not blank the whole app. The page shows a calm fallback with a retry, the rest of
// the shell keeps working, and only the kind of error is counted (no message, stack or data leaves the browser).
const roots=new Set(['beranda','ringkasan','harian','rencana','catatan','simulasi','keputusan','data','akses','bantu','ruang-uji','bersama']);

export function errorKind(error) {
  const text=String(error?.message??error??'');
  return /dynamically imported module|Importing a module script failed|Failed to fetch dynamically|ChunkLoadError|Loading chunk/i.test(text)?'chunk':'render';
}

export function reportError(kind,route) {
  const root=String(route??'').split('/')[0];
  track('error.'+kind+(roots.has(root)?'.'+root:''));
}

const reloadKey='coinoy.chunk-reload';

function Fallback({kind,retry}) {
  const {t}=useCopy();
  return <section className="page-error" role="alert">
    <h2>{t(kind==='chunk'?'Coinoy baru saja diperbarui':'Bagian ini gagal dimuat')}</h2>
    <p>{t(kind==='chunk'?'Muat ulang supaya memakai versi terbaru. Datamu tetap aman.':'Datamu tetap aman. Coba muat ulang bagian ini, atau kembali ke Beranda.')}</p>
    <div className="page-error-actions">
      <button type="button" className="btn primary" onClick={kind==='chunk'?()=>window.location.reload():retry}>
        <RotateCw size={16} aria-hidden="true"/>{t(kind==='chunk'?'Muat ulang Coinoy':'Muat ulang bagian ini')}
      </button>
      <a className="btn" href="#beranda" onClick={retry}><House size={16} aria-hidden="true"/>{t('Kembali ke Beranda')}</a>
    </div>
  </section>;
}

export class PageBoundary extends Component {
  constructor(props) {
    super(props);
    this.state={error:null};
    this.retry=()=>this.setState({error:null});
  }
  static getDerivedStateFromError(error) {
    return {error};
  }
  componentDidCatch(error) {
    const kind=errorKind(error);
    reportError(kind,this.props.route);
    // A chunk from the previous release is gone after a deploy: reload once by itself, then let the person decide.
    if(kind==='chunk') {
      try {
        if(!sessionStorage.getItem(reloadKey)) { sessionStorage.setItem(reloadKey,'1'); window.location.reload(); }
      } catch {}
    }
  }
  componentDidUpdate(previous) {
    if(this.state.error&&previous.route!==this.props.route)this.retry();
  }
  render() {
    return this.state.error?<Fallback kind={errorKind(this.state.error)} retry={this.retry}/>:this.props.children;
  }
}

// Errors outside React (event handlers, timers, promises) are counted the same way.
export function watchGlobalErrors(route) {
  if(typeof window==='undefined')return ()=>{};
  let last=0;
  const count=kind=>{const now=Date.now();if(now-last<5000)return;last=now;reportError(kind,route());};
  const onError=event=>{if(event?.error||event?.message)count('script');};
  const onRejection=event=>count(errorKind(event?.reason)==='chunk'?'chunk':'promise');
  window.addEventListener('error',onError);
  window.addEventListener('unhandledrejection',onRejection);
  try { setTimeout(()=>sessionStorage.removeItem(reloadKey),10_000); } catch {}
  return ()=>{window.removeEventListener('error',onError);window.removeEventListener('unhandledrejection',onRejection);};
}
