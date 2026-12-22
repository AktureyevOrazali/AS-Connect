import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFileSync } from 'node:fs'
import { brotliCompressSync, gzipSync, constants } from 'node:zlib'

const httpsConfig = process.env.AZIA_HTTPS_CONFIG
  ? JSON.parse(readFileSync(process.env.AZIA_HTTPS_CONFIG, 'utf8').replace(/^\uFEFF/, '')) as { pfxPath: string; passphrase: string }
  : undefined
const apiTarget = process.env.AZIA_API_TARGET || 'http://127.0.0.1:3001'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.ASSET_BASE_URL || '/',
  envDir: process.env.AZIA_FRONTEND_ENV_DIR,
  plugins: [react(), tailwindcss(), {
    name: 'precompressed-assets',
    generateBundle(_options, bundle) {
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (!/\.(js|css|svg|html|json)$/.test(fileName)) continue;
        const source = asset.type === 'chunk' ? asset.code : asset.source;
        const buffer = typeof source === 'string' ? Buffer.from(source) : Buffer.from(source);
        if (buffer.length < 1024) continue;
        this.emitFile({ type: 'asset', fileName: `${fileName}.br`, source: brotliCompressSync(buffer, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }) });
        this.emitFile({ type: 'asset', fileName: `${fileName}.gz`, source: gzipSync(buffer, { level: 9 }) });
      }
    },
  }],
  server: {
    port: httpsConfig ? 5175 : 5174,
    https: httpsConfig ? { pfx: readFileSync(httpsConfig.pfxPath), passphrase: httpsConfig.passphrase } : undefined,
    host: '0.0.0.0',
    strictPort: true,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/uploads': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
