// Lint (G2) e as regras de código que o ESLint enxerga melhor que um grep: G5, B1 e B3.
// Cobre todo o código de api/ e web/; o único recorte é config/, que define a própria G5.
import tseslint from 'typescript-eslint'
import balcao from './regras-eslint.mjs'

const CODIGO = '{ts,tsx,mts,cts,js,jsx,mjs,cjs}'

export default tseslint.config(
  {
    files: [`api/**/*.${CODIGO}`, `web/**/*.${CODIGO}`],
    extends: [tseslint.configs.recommended],
    // Comentário eslint-disable não desliga nada: vira violação.
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
    plugins: { balcao },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'all', argsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': true, 'ts-nocheck': true, 'ts-check': false },
      ],
    },
  },
  {
    files: [`api/src/**/*.${CODIGO}`],
    ignores: ['api/src/config/**'],
    rules: { 'balcao/process-env-so-em-config': 'error' },
  },
  {
    files: [`web/src/**/*.${CODIGO}`],
    ignores: ['web/src/config/**'],
    rules: { 'balcao/import-meta-env-so-em-config': 'error' },
  },
  {
    files: [`api/src/**/*.${CODIGO}`, `web/src/**/*.${CODIGO}`],
    rules: { 'balcao/sem-endereco-fixo': 'error', 'balcao/sem-supressao': 'error' },
  },
)
