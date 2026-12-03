import {useState} from 'react';
import {BriefcaseBusiness,Calculator,CalendarDays,ChevronDown,FolderOpen,HandCoins,List,Settings2,Target,TrendingUp,Wallet,WalletCards} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {featureCategories} from './navigation.js';

const icons={
  transactions:List,accounts:WalletCards,budget:Wallet,goals:Target,cash:CalendarDays,simulation:Calculator,
  split:HandCoins,portfolio:TrendingUp,business:BriefcaseBusiness,documents:FolderOpen,settings:Settings2,
};

// Each category is introduced by the question it answers, so people pick by need rather than by feature name.
export const categoryHints={
  transactions:'Uangku habis ke mana?',accounts:'Uangku ada di mana saja?',budget:'Sisa gajiku berapa?',
  goals:'Kapan tabunganku tercapai?',cash:'Cukup sampai gajian?',simulation:'Kalau beli ini, gimana?',
  split:'Bagi biaya dengan orang lain',portfolio:'Kekayaanku berapa?',business:'Usaha, invoice, dan piutang',
  documents:'Simpan struk dan laporan',settings:'Akun, data, bahasa',
};

// Shown later for people who just want the basics.
const advanced=new Set(['portfolio','business','documents']);

// Three groups with their own colour, so ten similar tiles read as day-to-day money, planning, and everything else.
const groups=[
  ['daily','Sehari-hari',['transactions','accounts']],
  // The cash calendar lives under Simulasi in the tabs and breadcrumb, so it sits with planning here too.
  ['plan','Rencana',['budget','goals','cash','simulation']],
  ['more','Lainnya',['split','portfolio','business','documents','settings']],
];

export function FeatureMenu({privateStage,simple=false,order=null,hints={}}) {
  const {t}=useCopy();
  const [all,setAll]=useState(false);
  // Each mode puts the categories it uses most first; the rest keep their usual order.
  const rank=key=>{const index=order?.indexOf(key)??-1;return index<0?99:index;};
  const items=order?[...featureCategories(privateStage)].sort((a,b)=>rank(a[2])-rank(b[2])):featureCategories(privateStage);
  const shown=simple&&!all?items.filter(([,,key])=>!advanced.has(key)):items;
  const hidden=items.length-shown.length;
  return <section className="feature-menu" aria-labelledby="feature-menu-title" data-guide="categories">
    <h2 id="feature-menu-title">{t('Mau cek apa?')}</h2>
    <div className="feature-menu-groups">
      {groups.map(([tone,title,keys])=>{
        const members=shown.filter(([,,key])=>keys.includes(key));
        if(!members.length)return null;
        return <div key={tone} className="feature-menu-group" data-tone={tone}>
          <h3>{t(title)}</h3>
          <ul>
            {members.map(([href,label,key])=>{
              const Icon=icons[key];
              const hint=hints[key]??(!privateStage&&key==='transactions'?'Pemakaian & saldo akhir':categoryHints[key]);
              return <li key={href} data-guide={'cat-'+key}><a href={'#'+href}>
                <span className="feature-menu-icon"><Icon size={20} strokeWidth={1.8} aria-hidden="true"/></span>
                <span className="feature-menu-copy"><span>{t(hint)}</span><small>{t(label)}</small></span>
              </a></li>;
            })}
          </ul>
        </div>;
      })}
    </div>
    {hidden>0&&<button type="button" className="quiet feature-menu-more" onClick={()=>setAll(true)}>
      {t('Tampilkan {n} fitur lain',{n:hidden})} <ChevronDown size={15} aria-hidden="true"/></button>}
  </section>;
}
