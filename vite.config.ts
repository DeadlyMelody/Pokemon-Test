import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Embedded artwork (assets.ts / cosmetics-assets.ts) ships as base64 data
// URIs in source because deploys push text only. Inlining ~2.3MB of images
// into the JS bundle made first load slow, so at build time each data URI
// is emitted as a real hashed image file under assets/ (immutable-cached)
// and the export becomes its URL. The browser then downloads only the
// images a page actually shows. Dev keeps the data URIs as-is.
function extractEmbeddedImages(): Plugin {
  return {
    name: 'extract-embedded-images',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/(?:^|\/)(?:assets|cosmetics-assets)\.ts$/.test(id)) return null;
      let changed = false;
      const out = code.replace(
        /('?[\w-]+'?\s*:\s*)'data:image\/([\w.+-]+);base64,([A-Za-z0-9+/=]+)'/g,
        (_m, prefix: string, ext: string, b64: string) => {
          const key = prefix.replace(/['\s:]/g, '');
          const ref = this.emitFile({
            type: 'asset',
            name: `${key}.${ext === 'svg+xml' ? 'svg' : ext}`,
            source: Buffer.from(b64, 'base64'),
          });
          changed = true;
          return `${prefix}import.meta.ROLLUP_FILE_URL_${ref}`;
        },
      );
      return changed ? { code: out, map: null } : null;
    },
  };
}

export default defineConfig({
  plugins: [extractEmbeddedImages(), react()],
  root: 'client',
  build: { outDir: '../dist-client', emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': 'http://localhost:3000' } }
});
