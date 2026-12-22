import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

// Endereços desta cópia, gravados por scripts/subir.mjs. Sem a subida, não há banco para testar.
const AMBIENTE = '../.balcao/.env'
if (!existsSync(AMBIENTE)) throw new Error('Suba o ambiente antes: node scripts/subir.mjs')
process.loadEnvFile(AMBIENTE)
// O banco de teste é separado: estes testes apagam todas as tabelas.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST

export default defineConfig({
  test: {
    include: ['test/integration/**/*.test.ts'],
    globalSetup: ['test/integration/global-setup.ts'],
    fileParallelism: false,
  },
})
