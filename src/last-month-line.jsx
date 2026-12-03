import {ArrowRight} from 'lucide-react';
import {monthAfter} from '../domain/preview/values.js';
import {personalMonth} from '../domain/personal-ledger.js';
import {useCopy} from './i18n.jsx';
import {useFinance} from './daily/use-finance.js';

// One line under the plan's figure on Beranda: what last month's recorded transactions actually left, so the plan is
// never the only number on the first screen. The ledger read is shared with the cash-flow card, so no extra request.
export function LastMonthLine({session,request}) {
  const {t,money}=useCopy();
  const remote=useFinance(request,'/api/personal-ledger',session.space);
  const ledger=remote.data?.state.ledger, today=remote.data?.today;
  if(!ledger||!today)return null;
  const previous=monthAfter(today.slice(0,7)+'-01',-1).slice(0,7);
  const totals=personalMonth(ledger,previous,today);
  // Without both money in and money out the month says little about what was left.
  if(!totals.hasIncome||!totals.hasExpense)return null;
  return <a className="money-hero-actual" data-short={totals.net<0||undefined} href={'#harian/bulanan?bulan='+previous}>
    {t(totals.net<0?'Bulan lalu nyata: kurang {amount}':'Bulan lalu nyata: sisa {amount}',{amount:money(Math.abs(totals.net))})}
    <span>· {t('Lihat rekap')}</span><ArrowRight size={14} aria-hidden="true"/>
  </a>;
}
