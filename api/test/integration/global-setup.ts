import { execFileSync } from 'node:child_process'

// Cria o banco de teste, se faltar, e aplica as migrations.
export default function setup() {
  execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'pipe' })
}
