import {EMAIL_BANKS,bankLabel} from './email-banks.js';

// Automatic recording fails silently when forwarding breaks or a bank changes its template: nothing arrives, so nothing
// looks wrong. This reads the last arrival per source from the /api/bca view and flags a source that has gone quiet.
// Only sources that have received at least once are watched, so a bank that was never connected never warns.
export const quietDays=3;

const daysSince=(iso,now)=>Math.floor((Date.parse(now)-Date.parse(iso))/86_400_000);

export function bankHealth(view,now=new Date().toISOString()) {
  if(!view)return [];
  const sources=[];
  const bcaLast=[...Object.values(view.channels??{}).map(row=>row?.last??''),view.banks?.bca?.last??''].reduce((a,b)=>b>a?b:a,'');
  if(bcaLast)sources.push({bank:'bca',name:'BCA',last:bcaLast});
  for(const id of Object.keys(EMAIL_BANKS)) {
    const last=view.banks?.[id]?.last??'';
    if(last)sources.push({bank:id,name:bankLabel(id),last});
  }
  return sources.map(row=>{
    const days=Math.max(0,daysSince(row.last,now));
    return {...row,days,quiet:days>=quietDays};
  });
}

export const quietSources=(view,now)=>bankHealth(view,now).filter(row=>row.quiet);
