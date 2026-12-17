import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demo } from './backend/demo.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), demo()],
  // The merchant workspace has its own Vite server and test suite.
  optimizeDeps: { entries: ['index.html'] },
  test: { exclude: [...configDefaults.exclude, 'merchant/**'] },
  server: {
    watch: { ignored: ['**/backend/data/**', '**/merchant/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/data/**'] },
  },
})
