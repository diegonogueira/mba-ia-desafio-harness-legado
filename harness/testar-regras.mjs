#!/usr/bin/env node
// Testa os gates com variações que o kit-gates/ não traz: a mesma violação escrita de outras
// formas. Planta todas de uma vez, roda os gates uma vez, confere linha a linha e desfaz.
// Uso: node harness/testar-regras.mjs (com o git status limpo).
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const S = 'api/src/services'
const H = 'api/src/http'
const W = 'web/src'

// [regra, arquivo, código]. Regra null: o arquivo é apoio de outra violação.
const PLANTAR = [
  ['G1', `${S}/v-tipo.js`, `/** @type {number} */\nexport const total = 'muitos'\n`],
  ['G1', `${W}/v-tipo-tela.tsx`, `export const Tela = () => <p title={3}>oi</p>\n`],
  ['G1', `${S}/v-declaracao.d.ts`, `export interface Quebrada { campo: TipoQueNaoExiste }\n`],
  ['G1', `api/src/domain/v-null.ts`, `export const tamanho = (nome: string | null): number => nome.length\n`],
  ['G2', `${S}/v-any-generico.ts`, `export const itens = new Map<string, Array<any>>()\n`],
  ['G2', `${W}/v-any-as.tsx`, `export const Texto = ({ valor }: { valor: unknown }) => <p>{(valor as any).nome}</p>\n`],
  ['G2', `${W}/v-tipo-sem-uso.ts`, `import type { ReactNode } from 'react'\nexport const nada = 1\n`],
  ['G2', `${S}/v-catch.ts`, `export function ler(texto: string): unknown {\n  try {\n    return JSON.parse(texto)\n  } catch (erro) {\n    return null\n  }\n}\n`],
  ['G2', `${S}/v-suprimido.ts`, `// eslint-disable-next-line @typescript-eslint/no-explicit-any\nexport const x = (v: any): string => String(v)\n`],
  ['G2', `${S}/v-teste-any.test.ts`, `import { expect, it } from 'vitest'\nit('x', () => {\n  const v: any = 1\n  expect(v).toBe(1)\n})\n`],
  ['G3', `api/src/utils/v-throw.test.ts`, `import { it } from 'vitest'\nit('quebra', () => {\n  throw new Error('não')\n})\n`],
  ['G3', `${H}/v-carga.test.ts`, `import { it } from 'vitest'\nthrow new Error('não carrega')\nit('nunca roda', () => undefined)\n`],
  ['G3', `${S}/v-vazio.test.ts`, `export {}\n`],
  ['G3', `${S}/v-pulado.test.ts`, `import { it } from 'vitest'\nit.skip('pulado', () => undefined)\n`],
  ['G3', `${S}/v-only.test.ts`, `import { expect, it } from 'vitest'\nit.only('só este', () => expect(1).toBe(1))\n`],
  ['G4', `${H}/v-tipo-prisma.ts`, `import type { Ticket } from '@prisma/client'\nexport const id = (t: Ticket): string => t.id\n`],
  ['G4', `${H}/v-tipo-embutido.ts`, `export const id = (t: import('@prisma/client').Ticket): string => t.id\n`],
  ['G4', `${H}/routes/v-dinamico.ts`, `export const repo = async (): Promise<unknown> => import('../../repositories/user-repository')\n`],
  ['G4', `${H}/v-require.ts`, `// eslint aponta G2 também\nexport const repo: unknown = require('../repositories/user-repository')\n`],
  ['G4', `${H}/v-reexport.ts`, `export * from '../repositories/user-repository'\n`],
  ['G4', `${H}/v-reexport-tipo.ts`, `export type { UserRepository } from '../repositories/user-repository'\n`],
  ['G4', `${H}/middlewares/v-subcaminho.ts`, `import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library'\nexport const conhecido = (e: unknown): boolean => e instanceof PrismaClientKnownRequestError\n`],
  ['G4', `${H}/v-import-igual.ts`, `import repo = require('../repositories/user-repository')\nexport const r = repo.userRepository\n`],
  ['G5', `${S}/v-colchetes.ts`, `export const modo = (): string | undefined => process['env']['AI_MODE']\n`],
  ['G5', `${S}/v-desestrutura.ts`, `const { env } = process\nexport const modo = (): string | undefined => env.AI_MODE\n`],
  ['G5', `${S}/v-desestrutura-fundo.ts`, `const { AI_MODE } = process.env\nexport const modo = AI_MODE\n`],
  ['G5', `api/src/domain/v-importado.ts`, `import { env } from 'node:process'\nexport const modo = (): string | undefined => env.AI_MODE\n`],
  ['G5', `api/src/domain/v-importado-inteiro.ts`, `import proc from 'process'\nexport const modo = (): string | undefined => proc.env.AI_MODE\n`],
  ['G5', `api/src/domain/v-importado-estrela.ts`, `import * as proc from 'node:process'\nexport const modo = (): string | undefined => proc.env.AI_MODE\n`],
  ['G5', `${S}/v-apelido.ts`, `const p = process\nexport const modo = (): string | undefined => p.env.AI_MODE\n`],
  ['G5', `${S}/v-global.ts`, `export const modo = (): string | undefined => globalThis.process.env.AI_MODE\n`],
  ['G5', `${S}/v-opcional.ts`, `export const modo = (): string | undefined => process?.env?.AI_MODE\n`],
  ['G5', `${W}/v-meta-colchetes.ts`, `export const url = (): unknown => import.meta['env'].VITE_API_URL\n`],
  ['G5', `${W}/v-meta-desestrutura.ts`, `const { env } = import.meta\nexport const url = (): unknown => env.VITE_API_URL\n`],
  ['G5', `${W}/pages/V-meta-modo.tsx`, `export const Modo = () => <p>{import.meta.env.MODE}</p>\n`],
  ['G5', `${W}/v-meta-apelido.ts`, `const meta = import.meta\nexport const url = (): unknown => meta.env.VITE_API_URL\n`],
  ['G6', `${S}/v-multer.ts`, `import multer from 'multer'\nexport const envio = multer()\n`],
  ['G6', `${S}/v-multer-tipo.ts`, `import type { Multer } from 'multer'\nexport type Envio = Multer\n`],
  ['G6', `${S}/v-express-embutido.ts`, `export const ip = (req: import('express').Request): string | undefined => req.ip\n`],
  ['G6', `${S}/v-express-elidido.ts`, `import { Response } from 'express'\nexport const fim = (res: Response): void => void res.end()\n`],
  ['G6', `${S}/v-http-tipo.ts`, `import type { createApp } from '../http/app'\nexport type App = ReturnType<typeof createApp>\n`],
  ['G6', `${S}/interno/v-http-fundo.ts`, `export { asyncHandler } from '../../http/errors'\n`],
  ['G7', `api/src/jobs/v-openai-tipo.ts`, `import type OpenAI from 'openai'\nexport type Cliente = OpenAI\n`],
  ['G7', `api/src/domain/v-openai-sub.ts`, `import type { ChatCompletion } from 'openai/resources/chat/completions'\nexport type Resposta = ChatCompletion\n`],
  ['G7', `api/src/utils/v-openai-dinamico.ts`, `export const carregar = async (): Promise<unknown> => import('openai')\n`],
  ['G7', `${H}/v-openai-require.ts`, `export const ia: unknown = require('openai')\n`],
  ['G8', `${W}/v-api-tipo.ts`, `import type { Ticket } from '../../api/src/domain/ticket'\nexport type T = Ticket\n`],
  ['G8', `${W}/v-api-embutido.ts`, `export type T = import('../../api/src/domain/ticket').Ticket\n`],
  ['G8', `${W}/pages/V-api-valor.tsx`, `import { TICKET_STATUSES } from '../../../api/src/domain/ticket'\nexport const Lista = () => <p>{TICKET_STATUSES.join()}</p>\n`],
  ['G8', `${W}/v-api-reexport.ts`, `export * from '../../api/src/domain/user'\n`],
  ['G8', `${W}/v-api-dinamico.ts`, `export const carregar = async (): Promise<unknown> => import('../../api/src/domain/ticket')\n`],
  ['G9', `${S}/v-ciclo-1.ts`, `import { dois } from './v-ciclo-2'\nexport const um = (n: number): number => (n > 0 ? dois(n - 1) : 0)\n`],
  ['G9', `${S}/v-ciclo-2.ts`, `import { tres } from '../domain/v-ciclo-3'\nexport const dois = (n: number): number => (n > 0 ? tres(n - 1) : 0)\n`],
  ['G9', `api/src/domain/v-ciclo-3.ts`, `import { um } from '../services/v-ciclo-1'\nexport const tres = (n: number): number => (n > 0 ? um(n - 1) : 0)\n`],
  ['G9', `${W}/components/V-ciclo-a.tsx`, `import { B } from './V-ciclo-b'\nexport const A = ({ n }: { n: number }) => (n > 0 ? <B n={n - 1} /> : null)\n`],
  ['G9', `${W}/components/V-ciclo-b.tsx`, `import { A } from './V-ciclo-a'\nexport const B = ({ n }: { n: number }) => (n > 0 ? <A n={n - 1} /> : null)\n`],
  ['G9', `${S}/v-ciclo-tipo-a.ts`, `import type { TB } from './v-ciclo-tipo-b'\nexport type TA = { b?: TB }\n`],
  ['G9', `${S}/v-ciclo-tipo-b.ts`, `import type { TA } from './v-ciclo-tipo-a'\nexport type TB = { a?: TA }\n`],
  ['G9', `${S}/v-ciclo-proprio.ts`, `import * as eu from './v-ciclo-proprio'\nexport const chaves = (): string[] => Object.keys(eu)\n`],
  ['G10', `${W}/components/V-orfao.tsx`, `export default function Orfao() {\n  return <p>ninguém me usa</p>\n}\n`],
  ['G10', `${W}/v-orfao.css`, `.orfao { color: red }\n`],
  ['G10', `api/src/domain/v-orfao.json`, `{}\n`],
  ['G10', `api/src/utils/v-orfao.js`, `module.exports = { a: 1 }\n`],
  ['G10', `api/src/domain/v-orfao.d.ts`, `export interface Orfao { a: string }\n`],
  ['G10', `api/src/config/v-orfao-config.ts`, `export const limite = 3\n`],
  ['G10', `${S}/v-usado.ts`, `export const usado = (): number => 1\nexport type TipoSemUso = { a: string }\nexport interface InterfaceSemUso { a: string }\n`],
  [null, `${S}/v-usado.test.ts`, `import { expect, it } from 'vitest'\nimport { usado } from './v-usado'\nit('usa', () => expect(usado()).toBe(1))\n`],
  ['G10', `${S}/v-calado.ts`, `/** @public */\nexport const calado = 1\n`],
  ['B1', `api/src/utils/v-tmp.ts`, `export const pasta = '/tmp/balcao/relatorios'\n`],
  ['B2', `api/src/domain/v-prisma-tipo.ts`, `import type { User } from '@prisma/client'\nexport type U = User\n`],
  ['B3', `${S}/v-ts-ignore.ts`, `// @ts-ignore\nexport const n: number = 'x'\n`],
]
// [regra, pasta, campo do package.json, dependência]
const DEPENDENCIAS = [
  ['G10', 'web', 'dependencies', 'dayjs'],
  ['G10', 'api', 'devDependencies', 'chalk'],
  ['G10', 'api', 'dependencies', '@types/left-pad'],
  ['G10', 'web', 'optionalDependencies', 'is-odd'],
  ['G10', 'api', 'dependencies', 'pg'],
  ['G10', 'api', 'dependencies', 'dotenv'],
  ['G10', 'api', 'devDependencies', 'prettier'],
  ['G10', 'api', 'devDependencies', 'eslint'],
  ['G10', 'api', 'devDependencies', '@types/lodash'],
  ['G10', 'web', 'dependencies', 'react-is'],
  ['G10', 'web', 'dependencies', 'scheduler'],
  ['G10', 'web', 'devDependencies', 'postcss'],
  ['G10', 'web', 'devDependencies', 'vitest'],
]
// Usos legítimos: nenhuma regra desta lista pode acusar o arquivo.
const LIBERADOS = [
  [['G5'], 'api/src/config/v-ok-config.ts', `export const modo = process.env.AI_MODE\n`],
  [['G5'], 'web/src/config/v-ok-config.ts', `export const modo = import.meta.env.MODE\n`],
  [['G5'], `${S}/v-ok-process.ts`, `export const sair = (): void => process.exit(process.argv.length)\nconst processo = { env: 1 }\nexport const um = processo.env\n`],
  [['G7'], 'api/src/integrations/v-ok-openai.ts', `import OpenAI from 'openai'\nexport const cliente = (apiKey: string) => new OpenAI({ apiKey })\n`],
  [['B1'], `${S}/v-ok-porta.ts`, 'export const url = (porta: number): string => `http://localhost:${porta}`\n'],
]

const git = (...args) => execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8' })
if (git('status', '--porcelain').trim()) {
  console.error('O git status precisa estar limpo.')
  process.exit(2)
}

const pacotes = new Map(['api', 'web'].map((p) => [path.join(RAIZ, p, 'package.json'), fs.readFileSync(path.join(RAIZ, p, 'package.json'), 'utf8')]))
const criados = []
const pastas = []
function desfazer() {
  for (const arquivo of criados) fs.rmSync(arquivo, { force: true })
  for (const pasta of pastas.reverse()) if (fs.existsSync(pasta) && fs.readdirSync(pasta).length === 0) fs.rmdirSync(pasta)
  for (const [arquivo, texto] of pacotes) if (fs.readFileSync(arquivo, 'utf8') !== texto) fs.writeFileSync(arquivo, texto)
  criados.length = 0
  pastas.length = 0
}
process.on('exit', desfazer)
process.on('SIGINT', () => process.exit(130))
process.on('SIGTERM', () => process.exit(143))

for (const [, arquivo, codigo] of [...PLANTAR, ...LIBERADOS]) {
  const destino = path.join(RAIZ, arquivo)
  const nova = fs.mkdirSync(path.dirname(destino), { recursive: true })
  if (nova) pastas.push(nova)
  fs.writeFileSync(destino, codigo, { flag: 'wx' })
  criados.push(destino)
}
for (const [, pasta, campo, nome] of DEPENDENCIAS) {
  const arquivo = path.join(RAIZ, pasta, 'package.json')
  const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'))
  dados[campo] = { ...dados[campo], [nome]: '1.0.0' }
  fs.writeFileSync(arquivo, JSON.stringify(dados, null, 2))
}

const { stdout, status } = spawnSync(process.execPath, [path.join(RAIZ, 'scripts/gates.mjs')], { cwd: RAIZ, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
desfazer()

const linhas = stdout.slice(stdout.lastIndexOf('\nViolações (')).split('\n')
const acusou = (regra, texto) => linhas.some((l) => l.startsWith(`${regra} `) && l.includes(texto))
const erros = []
for (const [regra, arquivo] of PLANTAR) if (regra && !acusou(regra, `${arquivo} `)) erros.push(`NÃO BARRADA: ${regra} ${arquivo}`)
for (const [regra, pasta, , nome] of DEPENDENCIAS) if (!acusou(regra, `${pasta}/package.json - `) || !acusou(regra, `: ${nome}`)) erros.push(`NÃO BARRADA: ${regra} ${nome} em ${pasta}/`)
for (const [regras, arquivo] of LIBERADOS) for (const regra of regras) if (acusou(regra, `${arquivo} `)) erros.push(`ALARME FALSO: ${regra} ${arquivo}`)
if (status === 0) erros.push('Os gates saíram com código 0.')

const total = PLANTAR.filter(([regra]) => regra).length + DEPENDENCIAS.length + LIBERADOS.length
console.log(erros.length === 0 ? `${total} variações conferidas, todas como esperado.` : erros.join('\n'))
process.exitCode = erros.length === 0 ? 0 : 1
if (process.env.VERBOSO) console.log(stdout)
