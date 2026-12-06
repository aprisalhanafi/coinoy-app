import {useEffect,useRef,useState} from 'react';

const maxSeconds=30;
const sampleRate=16000;
export const sendSpeech=(request,space)=>(body,signal)=>request('/api/speech-to-text',space,{method:'POST',body,signal});

function permitted() {
  if(typeof window==='undefined')return false;
  const policy=document.permissionsPolicy??document.featurePolicy;
  return Boolean(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder&&window.AudioContext&&window.OfflineAudioContext&&
    (!policy?.allowsFeature||policy.allowsFeature('microphone')));
}

async function wavFrom(chunks,type) {
  const input=await new Blob(chunks,{type}).arrayBuffer();
  const context=new AudioContext();
  let decoded;
  try {decoded=await context.decodeAudioData(input);}
  finally {await context.close();}
  const frames=Math.min(sampleRate*maxSeconds,Math.floor(decoded.duration*sampleRate));
  if(frames<sampleRate/4)throw new Error('Rekaman terlalu singkat. Coba bicara lagi.');
  const offline=new OfflineAudioContext(1,frames,sampleRate);
  const source=offline.createBufferSource();
  source.buffer=decoded;
  source.connect(offline.destination);
  source.start();
  const channel=(await offline.startRendering()).getChannelData(0);
  const bytes=new Uint8Array(44+frames*2);
  const view=new DataView(bytes.buffer);
  for(const [offset,letters] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']]) {
    bytes.set(new TextEncoder().encode(letters),offset);
  }
  view.setUint32(4,bytes.length-8,true);
  view.setUint32(16,16,true);
  view.setUint16(20,1,true);
  view.setUint16(22,1,true);
  view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate*2,true);
  view.setUint16(32,2,true);
  view.setUint16(34,16,true);
  view.setUint32(40,frames*2,true);
  for(let index=0;index<frames;index++) {
    view.setInt16(44+index*2,Math.round(Math.max(-1,Math.min(1,channel[index]))*32767),true);
  }
  let binary='';
  for(let index=0;index<bytes.length;index+=8192)binary+=String.fromCharCode(...bytes.subarray(index,index+8192));
  return btoa(binary);
}

export function useDictation({transcribe,onFinal}) {
  const supported=Boolean(transcribe&&permitted());
  const [phase,setPhase]=useState('idle');
  const [error,setError]=useState('');
  const active=useRef(null);
  const final=useRef(onFinal);
  final.current=onFinal;

  function stop() {
    const recording=active.current;
    if(recording?.recorder?.state==='recording')recording.recorder.stop();
  }

  async function start() {
    if(!supported||active.current)return;
    const session={controller:new AbortController(),stream:null,recorder:null,timer:null};
    active.current=session;
    setError('');setPhase('starting');
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(session.controller.signal.aborted){stream.getTracks().forEach(track=>track.stop());return;}
      session.stream=stream;
      const recorder=new MediaRecorder(stream);
      session.recorder=recorder;
      const chunks=[];
      recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      recorder.onerror=()=>{
        if(active.current!==session)return;
        clearTimeout(session.timer);
        stream.getTracks().forEach(track=>track.stop());
        active.current=null;setPhase('idle');setError('Rekaman suara gagal. Coba mulai lagi.');
      };
      recorder.onstop=async()=>{
        clearTimeout(session.timer);
        stream.getTracks().forEach(track=>track.stop());
        if(active.current!==session)return;
        setPhase('transcribing');
        try {
          const audio=await wavFrom(chunks,recorder.mimeType);
          if(session.controller.signal.aborted)return;
          const response=await transcribe({audio},session.controller.signal);
          if(session.controller.signal.aborted)return;
          if(response?.text?.trim())final.current(response.text.trim());
          else setError('Belum terdengar suara. Coba dekatkan mikrofon lalu bicara lagi.');
        } catch(problem) {
          if(!session.controller.signal.aborted)setError(problem?.status?problem.message:
            problem?.message==='Rekaman terlalu singkat. Coba bicara lagi.'?problem.message:'Rekaman belum bisa ditranskrip. Coba lagi atau ketik pesanmu.');
        } finally {
          if(active.current===session){active.current=null;setPhase('idle');}
        }
      };
      recorder.start();
      session.timer=setTimeout(stop,maxSeconds*1000);
      setPhase('recording');
    } catch(problem) {
      if(active.current!==session)return;
      session.stream?.getTracks().forEach(track=>track.stop());
      active.current=null;setPhase('idle');
      setError(problem?.name==='NotAllowedError'
        ?'Izin mikrofon ditolak. Izinkan mikrofon di pengaturan situs, lalu coba lagi.'
        :'Mikrofon belum bisa digunakan. Cek perangkat atau ketik pesanmu.');
    }
  }

  function cancel() {
    const session=active.current;
    if(!session)return;
    active.current=null;
    session.controller.abort();
    clearTimeout(session.timer);
    if(session.recorder?.state==='recording')session.recorder.stop();
    session.stream?.getTracks().forEach(track=>track.stop());
    setPhase('idle');
  }

  useEffect(()=>()=>{
    const session=active.current;
    if(!session)return;
    active.current=null;
    session.controller.abort();
    clearTimeout(session.timer);
    if(session.recorder?.state==='recording')session.recorder.stop();
    session.stream?.getTracks().forEach(track=>track.stop());
  },[]);
  const listening=phase==='recording';
  return {supported,listening,busy:phase!=='idle',phase,error,stop,cancel,toggle:listening?stop:start};
}
