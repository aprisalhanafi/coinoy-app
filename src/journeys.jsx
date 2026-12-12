import { ArrowRight, ChevronRight } from 'lucide-react';
import { useCopy } from './i18n.jsx';

// A row of next-step buttons. Steps that matter right now (`reason`) move to the front and get a tinted surface,
// a short reason under the label, and an optional count badge; the rest stay in their usual order.
export function NextSteps({label,items}) {
  const {t}=useCopy();
  const rank=item=>item.badge>0?0:item.reason?1:2;
  const ordered=[...items].sort((a,b)=>rank(a)-rank(b));
  return <nav className="next-steps" aria-label={t(label)}>
    {ordered.map(({href,label:text,Icon,reason,badge})=><a key={href} className="next-step" href={'#'+href} data-emphasis={reason?'true':undefined}>
      {Icon&&<Icon className="next-step-icon" size={18} strokeWidth={1.8} aria-hidden="true"/>}
      <span className="next-step-copy"><strong>{t(text)}</strong>{reason&&<small>{reason}</small>}</span>
      {badge>0&&<span className="next-step-badge">{badge}</span>}
      <ArrowRight className="next-step-arrow" size={16} aria-hidden="true"/>
    </a>)}
  </nav>;
}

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

export function JourneyFollowUp({title,items}) {
  const {t}=useCopy();
  return <section className="journey-follow-up" aria-label={t(title)}>
    <h2>{t(title)}</h2>
    <JourneyLinks items={items}/>
  </section>;
}
