// Claude Code Stop hook: blocks the end of a turn when Coinoy code changed
// but docs/konteks.md (the shared agent memory) was not updated alongside it.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch {}
if (input.stop_hook_active) process.exit(0); // already asked once this turn

let changed;
try {
  const out = execFileSync('git', ['-C', repo, 'status', '--porcelain', '--untracked-files=all'], { encoding: 'utf8' });
  changed = out.split('\n').filter(Boolean).map(line => line.slice(3).replace(/^"|"$/g, '').split(' -> ').pop());
} catch { process.exit(0); }

const code = /^(src|domain|worker|migrations|public|scripts|test)\/|^(index\.html|wrangler\.jsonc|package\.json|vite\.config\.js)$/;
if (!changed.some(file => code.test(file)) || changed.includes('docs/konteks.md')) process.exit(0);

process.stdout.write(JSON.stringify({
  decision: 'block',
  reason: 'Kode Coinoy berubah tetapi docs/konteks.md belum diperbarui. Sebelum mengakhiri giliran, catat di docs/konteks.md keputusan baru beserta alasannya, preferensi pemilik, fitur yang berubah, dan status (commit, push, deploy, yang belum selesai). Ikuti aturan di AGENTS.md. Kalau memang tidak ada yang perlu dicatat, perbarui baris status saja.',
}));
