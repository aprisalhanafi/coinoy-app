import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { languageStrings } from './language-strings.js';

export const BRAND='Coinoy';
const preference='coinoy.language';
const Context=createContext(null);

export function readPreference(key,fallback) {
  try { return localStorage.getItem(key)??fallback; } catch { return fallback; }
}

export function writePreference(key,value) {
  try { localStorage.setItem(key,value); } catch { /* The in-memory setting still works. */ }
}

export function LanguageProvider({children}) {
  const [language,setLanguage]=useState(()=>readPreference(preference,'id')==='en'?'en':'id');
  useEffect(()=>{
    writePreference(preference,language);
    document.documentElement.lang=language;
    document.title=BRAND+(language==='en'?' · Money Planner':' · Perencana keuangan pribadi');
  },[language]);
  const copy=useMemo(()=>{
    const locale=language==='id'?'id-ID':'en-US';
    const message=(text,values={})=>{
      const source=typeof text==='string'?text:'';
      const csvError=source.match(/^Baris (\d+)\. ([\s\S]+)$/);
      if(csvError&&language==='en') return 'Row '+csvError[1]+'. '+message(csvError[2]);
      const phrase=Object.hasOwn(languageStrings,source)
        ?(language==='en'?languageStrings[source]:source.replaceAll('Ruang Dana',BRAND))
        :source;
      return phrase.replace(/\{(\w+)\}/g,(match,name)=>Object.hasOwn(values,name)?String(values[name]):match);
    };
    const number=new Intl.NumberFormat(locale,{maximumFractionDigits:0});
    const decimals=new Intl.NumberFormat(locale,{maximumFractionDigits:8});
    const fraction=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
    const dates=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
    const days=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
    const prefix=language==='id'?'Rp':'IDR';
    const money=n=>Number.isFinite(n)?(n<0?'−':'')+prefix+' '+number.format(Math.abs(n)):'—';
    return {language,locale,setLanguage,t:message,prefix,money,
      signed:n=>Number.isFinite(n)&&n>0?'+'+money(n):money(n),
      percent:n=>Number.isFinite(n)?fraction.format(n*100)+'%':'—',
      number:n=>Number.isFinite(n)?number.format(n):'—',
      decimal:n=>Number.isFinite(n)?decimals.format(n):'—',
      month:period=>period?dates.format(new Date(period+'-15T00:00:00Z')):message('Belum tercatat'),
      // A calendar day such as 2026-11-25 shown the way people read it ("25 Nov 2026").
      day:value=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?days.format(new Date(value+'T12:00:00Z')):value??'—',
    };
  },[language]);
  return <Context.Provider value={copy}>{children}</Context.Provider>;
}

export function useCopy() {
  return useContext(Context);
}
