import { ArrowLeft, ChevronRight } from 'lucide-react';
import { useCopy } from './i18n.jsx';

export function JourneyLinks({items}) {
  const {t}=useCopy();
  return <ul className="journey-links">
    {items.map(({href,label,description,Icon})=><li key={href}>
      <a className="journey-link" href={'#'+href}>
        {Icon&&<Icon className="journey-icon" size={20} strokeWidth={1.7} aria-hidden="true"/>}
        <span className="journey-link-copy"><strong>{t(label)}</strong>
          {description&&<small>{t(description)}</small>}</span>
        <ChevronRight size={17} className="journey-chevron" aria-hidden="true"/>
      </a>
    </li>)}
  </ul>;
}

export function JourneyIndex({groups}) {
  const {t}=useCopy();
  return <div className="journey-index">
    {groups.map(({title,items})=><section key={title} aria-label={t(title)}>
      <h2>{t(title)}</h2>
      <JourneyLinks items={items}/>
    </section>)}
  </div>;
}

export function JourneyBack({href,label}) {
  const {t}=useCopy();
  return <a className="journey-back" href={'#'+href}><ArrowLeft size={16} aria-hidden="true"/>{t(label)}</a>;
}

export function JourneyFollowUp({title,items}) {
  const {t}=useCopy();
  return <section className="journey-follow-up" aria-label={t(title)}>
    <h2>{t(title)}</h2>
    <JourneyLinks items={items}/>
  </section>;
}
