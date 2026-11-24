import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useCopy } from './i18n.jsx';

const steps=[
  ['priority','Mulai dari langkah utama','Di sini muncul prioritas berdasarkan angka rencana. Ikuti tombolnya untuk langsung membuka pos yang perlu ditinjau.'],
  ['scenario','Coba dulu sebelum memutuskan','Masukkan tagihan baru, biaya sekali bayar, atau pengurangan pemasukan untuk melihat pengaruhnya pada sisa kas dan target.'],
  ['completion','Lengkapi angka yang dipakai','Progres ini menunjukkan data yang sudah terisi. Pilih salah satu baris untuk melengkapi bagian yang sesuai.'],
];
const dailyStep=['shortcuts','Buka tugas sesuai kebutuhan','Pilih Tinjau gajian saat uang sudah masuk, Cek kalender kas sebelum berbelanja, atau Catat realisasi saat menutup bulan.'];
const clamp=(value,min,max)=>Math.max(min,Math.min(value,Math.max(min,max)));

export function Guide({onFinish,privateStage}) {
  const {t,language}=useCopy();
  const [step,setStep]=useState(0);
  const modal=useRef(null);
  const card=useRef(null);
  const highlight=useRef(null);
  const heading=useRef(null);
  const tour=privateStage?[steps[0],dailyStep,...steps.slice(1)]:steps;
  const [target,title,description]=tour[step];

  useLayoutEffect(()=>{
    const dialog=modal.current;
    const previous=document.activeElement;
    dialog.showModal();
    return ()=>{
      if(dialog.open) dialog.close();
      if(previous instanceof HTMLElement&&previous.isConnected) previous.focus({preventScroll:true});
    };
  },[]);

  useLayoutEffect(()=>{
    const anchor=document.querySelector('[data-guide="'+target+'"]');
    const marker=highlight.current;
    const coach=card.current;
    function place() {
      const width=document.documentElement.clientWidth;
      const height=document.documentElement.clientHeight;
      const rect=anchor?.getBoundingClientRect();
      const coachWidth=coach.offsetWidth;
      const coachHeight=coach.offsetHeight;
      const visible=Boolean(rect&&rect.bottom>60&&rect.top<height-60);
      marker.hidden=!visible;
      if(!visible) {
        coach.style.left=clamp((width-coachWidth)/2,12,width-coachWidth-12)+'px';
        coach.style.top=clamp((height-coachHeight)/2,12,height-coachHeight-12)+'px';
        return;
      }
      const x=Math.max(8,rect.left-6);
      const y=clamp(rect.top-6,8,height-28);
      const right=Math.min(width-8,rect.right+6);
      const bottom=clamp(rect.bottom+6,y+18,height-8);
      Object.assign(marker.style,{left:x+'px',top:y+'px',width:right-x+'px',height:bottom-y+'px'});
      const roomBelow=height-bottom-coachHeight;
      const top=roomBelow>=24?bottom+14:y-coachHeight>=24?y-coachHeight-14:height-coachHeight-18;
      coach.style.left=clamp(rect.left,12,width-coachWidth-12)+'px';
      coach.style.top=clamp(top,12,height-coachHeight-12)+'px';
    }
    if(anchor) {
      const rect=anchor.getBoundingClientRect();
      const height=document.documentElement.clientHeight;
      const reserve=card.current.offsetHeight+35;
      if(rect.top<16||rect.bottom>height-reserve) {
        const desired=rect.height+reserve<height?Math.max(24,(height-rect.height-reserve)/2):24;
        window.scrollTo({top:window.scrollY+rect.top-desired,behavior:'instant'});
      }
    }
    place();
    heading.current.focus({preventScroll:true});
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,{passive:true});
    const observer=new ResizeObserver(place);
    observer.observe(coach);
    if(anchor) observer.observe(anchor);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',place);
      window.removeEventListener('scroll',place);
    };
  },[target,language]);

  return <dialog className="tour-modal" ref={modal} aria-labelledby="guide-title" aria-describedby="guide-description"
    onCancel={event=>{event.preventDefault();onFinish();}}>
    <div ref={highlight} className="tour-highlight" aria-hidden="true"/>
    <div ref={card} className="tour-card">
      <div className="tour-header"><span>{t('Panduan')} · {step+1}/{tour.length}</span>
        <button type="button" className="quiet" onClick={onFinish}>{t('Lewati panduan')}</button></div>
      <h2 id="guide-title" ref={heading} tabIndex={-1}>{t(title)}</h2>
      <p id="guide-description">{t(description)}</p>
      <div className="tour-actions">
        {step>0?<button type="button" className="quiet" onClick={()=>setStep(n=>n-1)}><ArrowLeft size={17} aria-hidden="true"/> {t('Kembali')}</button>:<span/>}
        <button type="button" className="btn primary" onClick={()=>step===tour.length-1?onFinish():setStep(n=>n+1)}>
          {t(step===tour.length-1?'Selesai':'Lanjut')} <ArrowRight size={17} aria-hidden="true"/>
        </button>
      </div>
    </div>
  </dialog>;
}
