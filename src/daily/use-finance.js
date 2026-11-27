import {useCallback,useEffect,useRef,useState} from 'react';

const conflictCodes=new Set(['daily_changed','shared_changed','workspace_changed','profile_changed','bca_changed']);

export function useFinance(request,path,space) {
  const [data,setData]=useState(null);
  const [error,setError]=useState(null);
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(null);
  const running=useRef(null);
  const background=useRef(null);

  const load=useCallback(async()=>{
    if(running.current)return;
    background.current?.abort();
    const controller=new AbortController();
    running.current=controller;setBusy(true);setError(null);
    try {
      const result=await request(path,space,{signal:controller.signal});
      if(!controller.signal.aborted){setData(result);setRetry(null);}
    } catch(error) {if(!controller.signal.aborted)setError(error);}
    finally {if(running.current===controller){running.current=null;setBusy(false);}}
  },[request,path,space]);

  const refresh=useCallback(async()=>{
    if(running.current||background.current)return;
    const controller=new AbortController();
    background.current=controller;
    try {
      const result=await request(path,space,{signal:controller.signal});
      if(!controller.signal.aborted&&!running.current)setData(result);
    } catch { /* The last successful view remains usable. */ }
    finally {if(background.current===controller)background.current=null;}
  },[request,path,space]);

  useEffect(()=>{
    void load();
    return ()=>{running.current?.abort();running.current=null;background.current?.abort();background.current=null;};
  },[load]);

  async function submit(command,apply) {
    if(running.current)return null;
    background.current?.abort();
    const controller=new AbortController();
    running.current=controller;
    setBusy(true);setError(null);
    try {
      const result=await request(path,space,{method:'POST',body:command,signal:controller.signal});
      if(controller.signal.aborted)return null;
      setData(previous=>apply(previous,result));setRetry(null);
      return result;
    } catch(error) {
      if(!controller.signal.aborted){
        setError(error);
        setRetry(!error.status||error.status>=500?{command,apply}:null);
      }
      return null;
    } finally {if(running.current===controller){running.current=null;setBusy(false);}}
  }
  const conflict=conflictCodes.has(error?.code);
  return {data,error,busy,blocked:busy||conflict||Boolean(retry),conflict,retry:retry?()=>submit(retry.command,retry.apply):null,
    send:(command,apply)=>conflict||retry?null:submit(command,apply),load,refresh};
}

export function useVisibleFinanceRefresh(refresh,enabled) {
  useEffect(()=>{
    if(!enabled)return;
    const read=()=>{if(document.visibilityState==='visible')void refresh();};
    const interval=window.setInterval(read,45_000);
    document.addEventListener('visibilitychange',read);
    window.addEventListener('focus',read);
    return ()=>{
      clearInterval(interval);
      document.removeEventListener('visibilitychange',read);
      window.removeEventListener('focus',read);
    };
  },[enabled,refresh]);
}
