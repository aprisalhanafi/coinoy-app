import {useMemo} from 'react';
import {ArrowRight,Sparkles} from 'lucide-react';
import {reviewReady,reviewYear} from '../domain/year-review.js';
import {useCopy} from './i18n.jsx';
import './year-review.css';

// Beranda links here in December and January, once the year has at least three recorded months.
export function YearReviewLink({ledger,today,className=''}) {
  const {t}=useCopy();
  const year=today?reviewYear(today):null;
  const ready=useMemo(()=>reviewReady(ledger,today),[ledger,today]);
  if(!ready)return null;
  return <a className={'year-review-link '+className} href="#harian/kilas">
    <Sparkles size={17} aria-hidden="true"/>
    <span>{t('Kilas Balik {year} sudah siap',{year})}</span>
    <ArrowRight size={16} aria-hidden="true"/>
  </a>;
}
