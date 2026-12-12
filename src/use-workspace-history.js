import {useEffect,useRef,useState} from 'react';

function currentEntry() {
  if(history.state?.coinoyPage)return history.state.coinoyPage;
  const entry={id:crypto.randomUUID(),fromApp:false};
  history.replaceState({...history.state,coinoyPage:entry},'');
  return entry;
}

export function useWorkspaceHistory(onChange,checkInvite) {
  const [page,setPage]=useState(()=>({address:location.hash,focus:false,scroll:null}));
  const visited=useRef(null);
  const positions=useRef(new Map());

  useEffect(()=>{
    const previousRestoration=history.scrollRestoration;
    history.scrollRestoration='manual';
    visited.current={id:currentEntry().id,address:location.hash};

    function rememberScroll() {
      const id=history.state?.coinoyPage?.id;
      if(id&&id===visited.current.id) {
        const position=positions.current.get(id);
        positions.current.set(id,{...position,scroll:window.scrollY});
      }
    }
    function restorePage() {
      if(checkInvite()||location.hash==='#content')return;
      const entry=currentEntry();
      const address=location.hash;
      if(visited.current.id===entry.id&&visited.current.address===address)return;
      visited.current={id:entry.id,address};
      const position=positions.current.get(entry.id)??entry;
      onChange();
      setPage({address,focus:true,scroll:position.scroll??0,source:position.source});
    }
    window.addEventListener('scroll',rememberScroll,{passive:true});
    window.addEventListener('popstate',restorePage);
    window.addEventListener('hashchange',restorePage);
    return ()=>{
      history.scrollRestoration=previousRestoration;
      window.removeEventListener('scroll',rememberScroll);
      window.removeEventListener('popstate',restorePage);
      window.removeEventListener('hashchange',restorePage);
    };
  },[onChange,checkInvite]);

  function navigate(next,{replace=false,keepPosition=false,reselect=false,source}={}) {
    const address='#'+next;
    if(location.hash===address||(!location.hash&&next==='ringkasan')) {
      if(reselect)setPage({address:location.hash,focus:true,scroll:0});
      return;
    }
    const current=currentEntry();
    const position={scroll:window.scrollY,source};
    positions.current.set(current.id,position);
    if(replace) {
      history.replaceState({...history.state,coinoyPage:{id:current.id,fromApp:current.fromApp}},'',address);
      visited.current={id:current.id,address};
      positions.current.set(current.id,{scroll:keepPosition?position.scroll:0});
    } else {
      history.replaceState({...history.state,coinoyPage:{...current,scroll:position.scroll}},'');
      const entry={id:crypto.randomUUID(),fromApp:true};
      history.pushState({coinoyPage:entry},'',address);
      visited.current={id:entry.id,address};
    }
    onChange();
    if(!keepPosition)window.scrollTo(0,0);
    setPage({address,focus:!keepPosition,scroll:keepPosition?null:0});
  }

  function goBack(fallback) {
    if(history.state?.coinoyPage?.fromApp)history.back();
    else navigate(fallback,{replace:true});
  }

  return {page,navigate,goBack};
}
