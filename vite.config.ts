import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { demo } from './backend/demo.mjs'

export default defineConfig({
  plugins: [react(), tailwindcss(), demo()],
  server: {
    watch: { ignored: ['**/backend/data/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/backend/data/**'] },
  },
})
