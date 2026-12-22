import { execFileSync } from 'node:child_process'

// Cria o banco de teste, se faltar, e aplica as migrations.
export default function setup() {
  if (!process.env.DATABASE_URL) throw new Error('Suba o ambiente antes: node scripts/subir.mjs')
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'pipe' })
}
