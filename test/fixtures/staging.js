import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {jakartaDate} from '../../domain/cash-calendar.js';
import {newState} from '../../domain/finance.js';
import worker from '../../worker/index.js';
import {hash,randomToken,seal,vaultKeys} from '../../worker/crypto.js';
import {contactHash} from '../../worker/shared-finances.js';

export async function stage(t,{separate=false,assets,configured=false}={}) {
  const sql=new DatabaseSync(':memory:');
  t?.after(()=>sql.close());
  const migrations=new URL('../../migrations/',import.meta.url);
  for(const name of readdirSync(migrations).sort())sql.exec(readFileSync(new URL(name,migrations),'utf8'));
  const db={
    prepare(query){
      const statement=sql.prepare(query);
      return {bind(...values){
        const run=()=>({meta:{changes:Number(statement.run(...values).changes)}});
        return {
          first:async column=>{
            const row=statement.get(...values);
            return (column?row?.[column]:row)??null;
          },
          all:async()=>({results:statement.all(...values)}),
          run,
        };
      }};
    },
    async batch(statements) {
      sql.exec('BEGIN');
      try {
        const result=statements.map(statement=>statement.run());
        sql.exec('COMMIT');
        return result;
      } catch(error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  const env={DB:db,ASSETS:assets,VAULT_KEY:randomToken(),OWNER_RECOVERY_KEY:randomToken(),COINOY_STAGING:'1'};
  const keys=await vaultKeys(env.VAULT_KEY);
  const now=Math.floor(Date.now()/1000),today=jakartaDate(new Date(now*1000));
  async function seedSpace(space,name) {
    sql.prepare('INSERT INTO spaces (id,created_at) VALUES(?,?)').run(space,now);
    const plan=newState();
    plan.members.owner.name=name;
    if(configured) {
      plan.onboarded=true;
      plan.members.owner.income=7_000_000;
      plan.members.owner.budget.workMeals=2_000_000;
    }
    const box=await seal(keys.data,plan,1,space);
    sql.prepare('INSERT INTO space_vaults (space_id,version,nonce,ciphertext,updated_at) VALUES(?,1,?,?,?)')
      .run(space,box.nonce,box.ciphertext,now);
  }
  if(!separate)await seedSpace('same-plan-space','Pemilik Uji');
  async function account(label,verified=true) {
    const space=separate?'workspace-'+label:'same-plan-space';
    if(separate)await seedSpace(space,label==='partner'?'Akun Uji Dua':'Akun Uji');
    const device='v2.'+randomToken(),session=randomToken(),email=label+'@example.test';
    const identity=verified?await hash(keys.auth,'identity:'+label):null;
    if(identity) {
      sql.prepare('INSERT INTO login_identities VALUES(?,?,?)').run(identity,space,now);
      sql.prepare('INSERT INTO verified_identity_contacts VALUES(?,?)').run(identity,await contactHash(keys.auth,email));
    }
    sql.prepare(`INSERT INTO space_devices (device_hash,role,pin_hash,label,expires_at,created_at,last_seen,
      session_hash,session_until,space_id,identity_hash) VALUES(?,?,?,?,?,?,?,?,?,?,?)`)
      .run(await hash(keys.auth,'device:'+device),'owner','disabled',label,now+3600,now,now,
        await hash(keys.auth,'session:'+session),now+3600,space,identity);
    return {cookies:['__Host-rd-device='+device,'__Host-rd-session='+session],email,space,identity};
  }
  const [owner,partner,other,pin]=await Promise.all([account('owner'),account('partner'),account('other'),account('pin',false)]);
  async function request(path,actor,payload,{isStage=true,authorization,profileEpoch,method=payload?'POST':'GET'}={}) {
    const origin='https://coinoy.test';
    const response=await worker.fetch(new Request(origin+path,{
      method,
      headers:{Cookie:actor?.cookies.join('; ')??'','X-Ruang-Space':actor?.space??'',Origin:origin,'Content-Type':'application/json',
        ...(authorization?{Authorization:authorization}:{}),...(profileEpoch?{'X-Coinoy-Profile':profileEpoch}:{})},
      body:payload?JSON.stringify(payload):undefined,
    }),isStage?env:{...env,COINOY_STAGING:'0'});
    return {status:response.status,body:await response.json(),cacheControl:response.headers.get('Cache-Control'),timing:response.headers.get('Server-Timing')};
  }
  return {sql,env,now,today,owner,partner,other,pin,request};
}
