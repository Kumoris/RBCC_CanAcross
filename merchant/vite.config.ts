import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { merchantMiddleware } from './server/deepseek'

export default defineConfig(({mode}) => ({
  server:{host:'localhost',strictPort:true},
  plugins:[react(),tailwindcss(),{
    name:'merchant-local-ai',
    configureServer(server) {
      // Read on demand so a local key can be configured without rebuilding the client.
      server.middlewares.use(merchantMiddleware(() => loadEnv(mode, server.config.envDir, 'DEEPSEEK_').DEEPSEEK_API_KEY))
    },
  }],
}))
