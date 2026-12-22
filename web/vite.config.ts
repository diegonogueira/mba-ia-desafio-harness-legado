import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// scripts/subir.mjs grava aqui a porta deste front e o endereço da API da mesma cópia.
const envDir = '../.balcao'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  envDir,
  server: {
    port: Number(loadEnv(mode, envDir, 'WEB_').WEB_PORT),
    strictPort: true,
  },
}))
