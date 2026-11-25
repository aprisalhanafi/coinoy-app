import {applyPrivateWorkspace,attentionForOffers,newPrivateWorkspace} from '../domain/private-workspace.js';
import {accountVault,failure,success} from './account-vault.js';
import {seal,unseal} from './crypto.js';

const documentId=/^[a-f0-9-]{36}$/i;
const address=(account,id)=>'private-document:'+account+':'+id;
const matchRevision='EXISTS(SELECT 1 FROM private_workspaces WHERE account_hash=? AND nonce=?)';

async function fileWrites({db,key,account,action,state,nonce}) {
  const file=action.type==='evidence'?action.file:action.type==='purchase-scenario'?action.upload?.file:null;
  if(file) {
    const document=state.evidence.at(-1);
    const boxed=await seal(key,{bytes:file.bytes},1,address(account,document.id));
    return [db.prepare(`INSERT INTO private_workspace_files(account_hash,document_id,nonce,ciphertext)
      SELECT ?,?,?,? WHERE ${matchRevision}`).bind(account,document.id,boxed.nonce,boxed.ciphertext,account,nonce)];
  }
  if(action.type==='evidence-remove') {
    return [db.prepare(`DELETE FROM private_workspace_files WHERE account_hash=? AND document_id=?
      AND ${matchRevision}`).bind(account,action.id,account,nonce)];
  }
  return [];
}

export const privateWorkspace=accountVault({
  table:'private_workspaces',
  namespace:'private-workspace',
  initial:newPrivateWorkspace,
  apply:applyPrivateWorkspace,
  relatedWrites:fileWrites,
  invalid:'Permintaan ruang pribadi tidak valid.',
  conflict:failure(409,'Ruang pribadi berubah di perangkat lain. Muat ulang data untuk melanjutkan.','workspace_changed'),
  capacity:'Ruang pribadi mencapai batas penyimpanan catatan. Ekspor data sebelum menambah catatan.',
});

export async function privateDocument(db,key,account,now,id) {
  const absent=failure(404,'Lampiran tidak tersedia.');
  if(!documentId.test(id??''))return absent;
  const {body:workspace}=await privateWorkspace(db,key,account,now);
  const document=workspace.state.evidence.find(item=>item.id===id);
  if(!document?.file)return absent;
  const row=await db.prepare(`SELECT version,nonce,ciphertext FROM private_workspace_files
    WHERE account_hash=? AND document_id=?`).bind(account,id).first();
  if(!row)return absent;
  const {bytes}=await unseal(key,row,address(account,id));
  return success({...document.file,bytes});
}

export async function privateAttention(db,key,account,now,space,loadInputs) {
  const {body:workspace}=await privateWorkspace(db,key,account,now);
  const offer=attentionForOffers(workspace.state.offers,workspace.today);
  const tracked=(workspace.state.purchaseScenarios??[]).find(item=>item.watch&&item.space===space);
  if(!tracked)return {offer};
  const context=await loadInputs();
  const {current}=tracked;
  const changed=current.planRevision!==context.planRevision||current.calendarRevision!==context.calendarRevision;
  return {offer,...(changed?{purchaseReview:{id:tracked.id,current,context}}:{})};
}
