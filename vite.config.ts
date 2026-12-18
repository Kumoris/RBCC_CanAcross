import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demo } from './backend/demo.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), demo()],
  // Node imports JSON with attributes. In the browser Vite bundles the same
  // data, so lower the shared vocabulary module alongside TS/JSX.
  esbuild: {
    include: [/\.(m?ts|[jt]sx)$/, /\/src\/ai\/vocabulary\.js$/],
    exclude: [],
    supported: { 'import-attributes': false },
  },
  build: {
    rollupOptions: {
      output: { manualChunks: id => /\/src\/data\/[^/]+\.json$/.test(id) ? 'dining-data' : undefined },
    },
  },
  // The merchant workspace has its own Vite server and test suite.
  optimizeDeps: { entries: ['index.html'] },
  test: { exclude: [...configDefaults.exclude, 'merchant/**'] },
  server: {
    watch: { ignored: ['**/backend/data/**', '**/merchant/**'] },
    fs: { deny: ['**/.env', '**/.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/data/**', '**/backend/ai/**', '**/preview.local/**'] },
  },
})
