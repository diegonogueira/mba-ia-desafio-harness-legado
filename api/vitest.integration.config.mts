import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Endereços desta cópia, gravados por scripts/subir.mjs. Não lance erro aqui se o arquivo faltar:
// o knip (G10) também lê esta configuração. Quem reclama é test/integration/global-setup.ts.
const AMBIENTE = '../.balcao/.env'
if (existsSync(AMBIENTE)) process.loadEnvFile(AMBIENTE)
// O banco de teste é separado: estes testes apagam todas as tabelas.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST ?? ''

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    globalSetup: ['test/integration/global-setup.ts'],
    fileParallelism: false,
  },
})
