import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demo } from './backend/demo.mjs'
import { loadEnv, type PreviewServer, type ViteDevServer } from 'vite'
import { merchantMiddleware } from './merchant/server/deepseek'

function connectMerchant(server: ViteDevServer | PreviewServer) {
  const { mode, root } = server.config
  server.middlewares.use(merchantMiddleware(() =>
    loadEnv(mode, root + '/merchant', 'DEEPSEEK_').DEEPSEEK_API_KEY
  ))
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), tailwindcss(), demo(), {
    name: 'merchant-ai',
    configureServer: connectMerchant,
    configurePreviewServer: connectMerchant,
  }],
  // Node imports JSON with attributes. In the browser Vite bundles the same
  // data, so lower the shared vocabulary module alongside TS/JSX.
  esbuild: {
    include: [/\.(m?ts|[jt]sx)$/, /\/src\/ai\/vocabulary\.js$/],
    exclude: [],
    supported: { 'import-attributes': false },
  },
  build: {
    copyPublicDir: !isSsrBuild,
    rollupOptions: {
      output: { manualChunks: id => /\/src\/data\/[^/]+\.json$/.test(id) ? 'dining-data' : undefined },
    },
  },
  // The merchant workspace has its own Vite server and test suite.
  optimizeDeps: { entries: ['index.html'] },
  test: { exclude: [...configDefaults.exclude, 'merchant/**'] },
  server: {
    watch: { ignored: ['**/backend/data/**', '**/merchant/**'] },
    fs: { deny: ['**/.env', '**/.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/data/**', '**/backend/ai/**', '**/merchant/server/**', '**/backend/merchant-dist/**', '**/preview.local/**'] },
  },
}))
