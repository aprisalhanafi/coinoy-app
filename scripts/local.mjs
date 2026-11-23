import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const port=args[0]??'8787';
if(!/^\d{4,5}$/.test(port)) throw new Error('Port tidak valid.');
const cli=path.join(root,'node_modules/wrangler/bin/wrangler.js');
const config=JSON.parse(await readFile(path.join(root,'wrangler.jsonc'),'utf8'));
delete config.ai;
config.workers_dev=false;
await writeFile(path.join(root,'wrangler.local.json'),JSON.stringify(config,null,2));
const localVars=path.join(root,'.dev.vars');
function run(program,parameters){
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[program,...parameters],{cwd:root,stdio:'inherit',windowsHide:true});
    child.once('error',reject);
    child.once('exit',code=>code===0?resolve():reject(new Error('Command exited with code '+code)));
  });
}
try{
  const vault=randomBytes(32).toString('base64url'), recovery=randomBytes(32).toString('base64url');
  await writeFile(localVars,'VAULT_KEY='+vault+'\nOWNER_RECOVERY_KEY='+recovery+'\n',{flag:'wx',mode:0o600});
}catch(error){if(error.code!=='EEXIST')throw error;}
const persist=['--persist-to',args[1]??path.join(root,'.wrangler/local')];
const scoped=['--config','wrangler.local.json'];
await run(path.join(root,'node_modules/vite/bin/vite.js'),['build']);
await run(cli,[...scoped,'d1','migrations','apply','ruang-dana','--local',...persist]);
await run(cli,[...scoped,'dev','--ip','127.0.0.1','--port',port,...persist]);
