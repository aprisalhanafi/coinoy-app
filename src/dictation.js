import { useCallback, useEffect, useRef, useState } from 'react';

function recognizer() {
  if(typeof window==='undefined')return null;
  // Hide dictation when the page's Permissions-Policy blocks the microphone.
  const policy=document.permissionsPolicy??document.featurePolicy;
  if(policy?.allowsFeature&&!policy.allowsFeature('microphone'))return null;
  return window.SpeechRecognition??window.webkitSpeechRecognition??null;
}

const problems={
  'not-allowed':'Izin mikrofon ditolak. Klik ikon di kiri alamat situs, izinkan Mikrofon, lalu tekan Dikte lagi.',
  'service-not-allowed':'Layanan dikte tidak tersedia di browser ini. Coba Chrome, Edge, atau Safari terbaru.',
  'no-speech':'Belum terdengar suara. Coba dekatkan mikrofon lalu bicara lagi.',
  'audio-capture':'Mikrofon tidak ditemukan.',
  network:'Dikte butuh koneksi internet.',
};

// Browser speech-to-text. Final phrases go to onFinal; the phrase in progress is exposed as `interim`.
export function useDictation({language,onFinal}) {
  const Engine=recognizer();
  const [listening,setListening]=useState(false);
  const [interim,setInterim]=useState('');
  const [error,setError]=useState('');
  const session=useRef(null);
  const final=useRef(onFinal);
  final.current=onFinal;

  const stop=useCallback(()=>{session.current?.stop();},[]);
  const start=useCallback(()=>{
    if(!Engine||session.current)return;
    const recognition=new Engine();
    recognition.lang=language==='en'?'en-US':'id-ID';
    recognition.continuous=true;
    recognition.interimResults=true;
    recognition.onresult=event=>{
      let pending='';
      for(let index=event.resultIndex;index<event.results.length;index++) {
        const result=event.results[index];
        if(result.isFinal)final.current(result[0].transcript.trim());
        else pending+=result[0].transcript;
      }
      setInterim(pending.trim());
    };
    recognition.onerror=event=>{if(event.error!=='aborted')setError(problems[event.error]??'Dikte berhenti karena kendala di browser.');};
    recognition.onend=()=>{session.current=null;setListening(false);setInterim('');};
    session.current=recognition;
    setError('');setListening(true);
    try { recognition.start(); } catch { session.current=null; setListening(false); }
  },[Engine,language]);

  useEffect(()=>()=>session.current?.abort(),[]);
  return {supported:Boolean(Engine),listening,interim,error,start,stop,toggle:listening?stop:start};
}
