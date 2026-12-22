#!/usr/bin/env node
// Derruba só o que a subida desta cópia iniciou. Os dados ficam, a não ser com --limpar.
import fs from 'node:fs'
import { ANEXOS, compose, conferirDocker, encerrar, gravarEstado, lerEstado, Falha, RAIZ, relatarFalha, travarCopia } from './lib/copia.mjs'

async function main() {
  const extras = process.argv.slice(2).filter((a) => a !== '--limpar')
  if (extras.length > 0) throw new Falha(`Opção desconhecida: ${extras.join(' ')}. Uso: node scripts/derrubar.mjs [--limpar]`)
  const limpar = process.argv.includes('--limpar')

  await travarCopia()
  const estado = lerEstado()
  await Promise.all(Object.values(estado.processos).map((p) => encerrar(p.pid)))
  estado.processos = {}
  gravarEstado(estado)

  conferirDocker()
  await compose(['down', '--remove-orphans', ...(limpar ? ['--volumes'] : [])])
  if (limpar) fs.rmSync(ANEXOS, { recursive: true, force: true })

  console.log(`Balcão de ${RAIZ} derrubado.`)
  console.log(limpar ? 'Banco e anexos desta cópia apagados.' : 'Banco e anexos guardados para a próxima subida (use --limpar para apagar).')
}

main().then(() => process.exit(0), relatarFalha)
