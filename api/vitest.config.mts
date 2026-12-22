import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    // Os unitários não usam banco nem dependem da subida: estes valores só satisfazem src/config/.
    env: {
      DATABASE_URL: 'postgresql://testes-unitarios-nao-usam-banco',
      PORT: '1',
      WEB_ORIGIN: 'http://front.teste',
      UPLOAD_DIR: 'anexos-de-teste',
      AI_MODE: 'fake',
    },
  },
})
