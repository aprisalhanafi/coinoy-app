export const speechModel='@cf/openai/whisper-large-v3-turbo';
const sampleRate=16000;
const maxAudioBytes=44+sampleRate*2*30;
export const maxSpeechBody=Math.ceil(maxAudioBytes/3)*4+128;

export function parseSpeechAudio(value) {
  if(typeof value!=='string'||!value||value.length>maxSpeechBody||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))return null;
  let decoded;
  try {decoded=atob(value);}catch {return null;}
  if(decoded.length<44+sampleRate/2||decoded.length>maxAudioBytes||decoded.slice(0,4)!=='RIFF'||
    decoded.slice(8,16)!=='WAVEfmt '||decoded.slice(36,40)!=='data')return null;
  const view=new DataView(Uint8Array.from(decoded.slice(0,44),char=>char.charCodeAt(0)).buffer);
  if(view.getUint32(4,true)!==decoded.length-8||view.getUint32(16,true)!==16||
    view.getUint16(20,true)!==1||view.getUint16(22,true)!==1||view.getUint32(24,true)!==sampleRate||
    view.getUint32(28,true)!==sampleRate*2||view.getUint16(32,true)!==2||view.getUint16(34,true)!==16||
    view.getUint32(40,true)!==decoded.length-44||(decoded.length-44)%2!==0)return null;
  return value;
}

export async function transcribeSpeech(binding,audio) {
  const result=await binding.run(speechModel,{audio,task:'transcribe',vad_filter:true});
  return typeof result?.text==='string'?result.text.trim().slice(0,2000):'';
}
