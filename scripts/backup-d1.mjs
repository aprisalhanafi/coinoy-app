// Off-Cloudflare backup of a Coinoy D1 database, checked by restoring it.
//
//   node scripts/backup-d1.mjs --env staging            → backups/coinoy-staging-YYYY-MM-DD.sql
//   node scripts/backup-d1.mjs --env production --dir "D:/Cadangan Coinoy"
//
// 1. `wrangler d1 export` writes the whole database as SQL (rows stay encrypted exactly as stored).
// 2. The file is loaded into an empty in-memory SQLite, the restore drill.
// 3. Row counts per table are compared with the live database. Any mismatch fails the run.
// Restoring for real: `npx wrangler d1 execute <database> --remote --file <backup.sql>` into an EMPTY database
// (create one with `wrangler d1 create`, apply nothing, import, then point the binding at it), or use D1 Time
// Travel for the last 30 days. The VAULT_KEY that sealed the rows is needed to read them; it is not in the backup.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const args=process.argv.slice(2);
const option=name=>{const index=args.indexOf('--'+name);return index>=0?args[index+1]:undefined;};
const env=option('env')??'staging';
const target=env==='production'?{name:'ruang-dana',flags:[]}:{name:'coinoy-staging',flags:['--env','staging']};
const dir=resolve(option('dir')??'backups');
mkdirSync(dir,{recursive:true});
const day=new Date().toISOString().slice(0,10);
const file=join(dir,`${target.name}-${day}.sql`);

// Wrangler's own entry point through Node, so arguments with spaces (the SQL) are passed as-is on Windows too.
const wranglerBin=fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js',import.meta.url));
const wrangler=(...rest)=>execFileSync(process.execPath,[wranglerBin,...rest],
  {encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:64*1024*1024});

wrangler('d1','export',target.name,'--remote',...target.flags,'--output',file);
const size=statSync(file).size;

// Restore drill: D1 exports rely on deferred foreign keys, so the check runs after everything is loaded.
const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
db.exec(readFileSync(file,'utf8'));
const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name")
  .all().map(row=>row.name);
const local=Object.fromEntries(tables.map(table=>[table,db.prepare(`SELECT COUNT(*) AS n FROM "${table}"`).get().n]));
const brokenLinks=db.prepare('PRAGMA foreign_key_check').all().length;

// One row with a count per table (D1 limits compound SELECTs, so no UNION).
const query='SELECT '+tables.map(table=>`(SELECT COUNT(*) FROM "${table}") AS "${table}"`).join(', ');
const output=wrangler('d1','execute',target.name,'--remote',...target.flags,'--json','--command',query);
const remote=JSON.parse(output.slice(output.indexOf('[')))[0].results[0];
const mismatched=tables.filter(table=>local[table]!==remote[table]);

console.log(`Backup ${file} (${Math.round(size/1024)} KB), ${tables.length} tables, ${Object.values(local).reduce((a,b)=>a+b,0)} rows.`);
console.log(`Restore drill: ${mismatched.length?'MISMATCH in '+mismatched.join(', '):'row counts match the live database'}; broken links ${brokenLinks}.`);
if(mismatched.length||brokenLinks)process.exit(1);
