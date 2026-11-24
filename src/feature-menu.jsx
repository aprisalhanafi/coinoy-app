import {BriefcaseBusiness,Calculator,CalendarDays,FolderOpen,HandCoins,List,Settings2,Target,TrendingUp,Wallet,WalletCards} from 'lucide-react';
import {useCopy} from './i18n.jsx';
import {featureCategories} from './navigation.js';

const icons={
  transactions:List,accounts:WalletCards,budget:Wallet,goals:Target,cash:CalendarDays,simulation:Calculator,
  split:HandCoins,portfolio:TrendingUp,business:BriefcaseBusiness,documents:FolderOpen,settings:Settings2,
};

export function FeatureMenu({privateStage}) {
  const {t}=useCopy();
  return <section className="feature-menu" aria-labelledby="feature-menu-title" data-guide="categories">
    <h2 id="feature-menu-title">{t('Kategori fitur')}</h2>
    <ul>
      {featureCategories(privateStage).map(([href,label,key])=>{
        const Icon=icons[key];
        return <li key={href}><a href={'#'+href}>
          <span className="feature-menu-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true"/></span>
          <span>{t(label)}</span>
        </a></li>;
      })}
    </ul>
  </section>;
}
