import {applyPersonalLedger,newPersonalLedger,normalizePersonalLedger,personalMonth} from '../domain/personal-ledger.js';
import {accountVault,failure} from './account-vault.js';

export const personalLedger=accountVault({
  table:'personal_ledgers',namespace:'personal-ledger',initial:newPersonalLedger,apply:applyPersonalLedger,normalize:normalizePersonalLedger,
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
