import {applyPersonalLedger,ledgerParts,accountCash,newPersonalLedger,normalizePersonalLedger,personalMonth} from '../domain/personal-ledger.js';
import {accountVault,failure} from './account-vault.js';

export const personalLedger=accountVault({
  table:'personal_ledgers',namespace:'personal-ledger',initial:newPersonalLedger,apply:applyPersonalLedger,normalize:normalizePersonalLedger,
  parts:ledgerParts,
  invalid:'Permintaan Harian tidak valid.',
  conflict:failure(409,'Catatan Harian berubah di perangkat lain. Muat ulang data untuk melanjutkan.','daily_changed'),
  capacity:'Catatan Harian mencapai kapasitas pilot. Ekspor data untuk menyimpan salinan.',
});

export async function postedPayday(db,key,identity,now) {
  const {body}=await personalLedger(db,key,identity,now);
  const month=body.today.slice(0,7);
  const {salary}=personalMonth(body.state.ledger,month,body.today);
  return {month,salary};
}

// Reads the cash balance from the person's accounts for the cash calendar, at most once per request.
export function accountBalance(env,keys,session,now) {
  let pending=null;
  return ()=>pending??=personalLedger(env.DB,keys.data,session.identity_hash,now)
    .then(({status,body})=>status===200?accountCash(body.state.ledger):null).catch(()=>null);
}
