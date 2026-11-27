import {createContext,useCallback,useContext,useEffect,useRef} from 'react';
import {UserRound} from 'lucide-react';
import {useFinance} from './daily/use-finance.js';
import {useCopy} from './i18n.jsx';

const AccountProfile=createContext(null);

export function AccountProfileProvider({children,request,space,epoch,navigate,allowDefault}) {
  const {setLanguage}=useCopy();
  const boundRequest=useCallback((path,space,options)=>request(path,space,{...options,profileEpoch:epoch}),
    [request,epoch]);
  const remote=useFinance(boundRequest,'/api/account-profile',space);
  const {language,startPage}=remote.data?.state??{};
  const started=useRef(false);
  useEffect(()=>{
    if(language)setLanguage(language);
  },[language,setLanguage]);
  useEffect(()=>{
    if(!startPage||started.current)return;
    started.current=true;
    if(allowDefault&&!location.hash&&startPage!=='ringkasan')navigate(startPage,{replace:true});
  },[allowDefault,startPage,navigate]);
  return <AccountProfile.Provider value={remote}>{children}</AccountProfile.Provider>;
}

export function useAccountProfile() {
  return useContext(AccountProfile);
}

export function AccountAvatar({name,photo,large=false}) {
  const initials=Array.from(name.trim()).slice(0,2).join('').toUpperCase();
  return <span className={'avatar'+(large?' avatar-large':'')} aria-hidden="true">
    {photo?<img src={photo} alt="" width={large?68:34} height={large?68:34}/>:
      initials||<UserRound size={large?26:17} strokeWidth={1.8}/>}
  </span>;
}
