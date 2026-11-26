import { useEffect, useState } from 'react';
import { readPreference, writePreference } from './i18n.jsx';

const idle={status:'idle'};

export function useBrief({space,available,scope,language,revision,configured,fetchBrief}) {
  const setting=space?'coinoy.ai.'+space:null;
  const [preference,setPreference]=useState(null);
  const enabled=Boolean(setting)&&(preference?.setting===setting?preference.enabled:readPreference(setting,'on')!=='off');
  const key=available&&enabled&&configured?`${space}:${scope}:${language}:${revision}`:null;
  const [snapshot,setSnapshot]=useState(null);

  useEffect(()=>{
    if(!key) return;
    const request=new AbortController();
    let retry;
    async function load(retrying) {
      try {
        const result=await fetchBrief(space,scope,language,request.signal);
        if(request.signal.aborted) return;
        if(result.status==='waiting'&&!retrying) {
          retry=window.setTimeout(()=>void load(true),3000);
        } else {
          setSnapshot({key,...result});
        }
      } catch (error) {
        if(!request.signal.aborted) setSnapshot({key,status:'unavailable',error});
      }
    }
    void load(false);
    return ()=>{request.abort();window.clearTimeout(retry);};
  },[key,space,scope,language,fetchBrief]);

  function toggle() {
    if(!setting) return;
    setSnapshot(null);
    setPreference({setting,enabled:!enabled});
    writePreference(setting,enabled?'off':'on');
  }
  const result=key?snapshot?.key===key?snapshot:{status:'loading'}:idle;
  return [{...result,available,enabled},toggle];
}
