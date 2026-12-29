import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Lists every built file in the offline worker, so that nothing is missing when there is no connection. */
function offline(): Plugin {
  let out = '';
  return {
    name: 'offline-files', apply: 'build',
    configResolved(c) { out = path.resolve(c.root, c.build.outDir); },
    closeBundle() {
      const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
      const files = walk(out).filter(f => !/(sw\.js|robots\.txt|\.map)$/.test(f)).sort();
      const hash = createHash('sha256'); for (const f of files) hash.update(path.relative(out, f)).update(readFileSync(f));
      const list = files.map(f => '/' + path.relative(out, f).split(path.sep).join('/'));
      const worker = readFileSync('src/sw.js', 'utf8'); hash.update(worker);
      writeFileSync(path.join(out, 'sw.js'), worker.replace('__BUILD__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
    },
  };
}
if (process.argv.includes('build') && !loadEnv('production', process.cwd(), 'VITE_').VITE_SUPABASE_URL) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY first. See .env.example.');
export default defineConfig({ plugins: [react(), offline()], build: { target: ['es2022', 'safari16.4'], sourcemap: false, assetsInlineLimit: 0 } });
