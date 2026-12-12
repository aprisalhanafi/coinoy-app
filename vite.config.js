import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const nodeRequire=createRequire(import.meta.url);
const cores=['lstm','simd-lstm','relaxedsimd-lstm'];
const ocrFiles=[
  ...cores.map(core=>['tesseract-core-'+core+'.wasm.js','tesseract.js-core/tesseract-core-'+core+'.wasm.js']),
  ...['ind','eng'].map(lang=>[lang+'.traineddata.gz','@tesseract.js-data/'+lang+'/4.0.0_best_int/'+lang+'.traineddata.gz']),
];

const localOcr={
  name:'coinoy-ocr-assets',
  apply:'build',
  generateBundle() {
    for(const [name,pkg] of ocrFiles) {
      this.emitFile({type:'asset',fileName:'ocr/'+name,source:readFileSync(nodeRequire.resolve(pkg))});
    }
  },
};

export default defineConfig({
  plugins:[react(),localOcr],
  build:{rollupOptions:{output:{manualChunks(id) {
    if(/\/node_modules\/(react|react-dom|scheduler)\//.test(id))return 'react-vendor';
  }}}},
});
