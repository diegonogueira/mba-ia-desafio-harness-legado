#!/usr/bin/env node
// Roda todos os gates em paralelo, sem parar na primeira falha, e termina com uma linha por
// violação: "<ID> <arquivo>". Uso: node scripts/gates.mjs [grupo...]. Detalhes em docs/gates.md.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { conferirDocs } from '../harness/conferir-docs.mjs'

const RAIZ = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))
const LIMITE_MS = 180000
const naRaiz = (...partes) => path.join(RAIZ, ...partes)
const relativo = (arquivo) => path.relative(RAIZ, path.resolve(RAIZ, arquivo)).split(path.sep).join('/')

const violacoes = []
const acusar = (id, arquivo, detalhe = '') => violacoes.push({ id, arquivo, detalhe: String(detalhe).split('\n')[0].trim() })

function rodar(script, args, cwd = RAIZ) {
  return new Promise((ok) => {
    const env = { ...process.env, NO_COLOR: '1', CI: '1' }
    delete env.FORCE_COLOR
    const filho = spawn(process.execPath, [script, ...args], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    let saida = ''
    let erro = ''
    filho.stdout.on('data', (d) => (saida += d))
    filho.stderr.on('data', (d) => (erro += d))
    const relogio = setTimeout(() => {
      erro += `\npassou de ${LIMITE_MS / 1000}s e foi interrompido`
      filho.kill('SIGKILL')
    }, LIMITE_MS)
    filho.once('close', (codigo) => {
      clearTimeout(relogio)
      ok({ codigo: codigo ?? 1, saida, erro })
    })
  })
}

// Ferramenta que falha sem apontar arquivo também é falha: gate quebrado não pode passar calado.
function conferirQuebra(id, alvo, antes, { codigo, saida, erro }) {
  if (codigo === 0 || violacoes.length > antes) return
  acusar(id, alvo, 'a ferramenta falhou sem apontar arquivo')
  console.log(`\n[${id}] saída da ferramenta em ${alvo}:\n${(erro.trim() || saida.trim()).slice(-3000)}`)
}

const lerJson = (texto) => {
  try {
    return JSON.parse(texto.slice(texto.search(/[[{]/)))
  } catch {
    return null
  }
}

// ---------- G1 ----------

async function tipos() {
  const projetos = [
    ['api', 'tsconfig.json'],
    ['api', 'tsconfig.configs.json'],
    ['web', 'tsconfig.json'],
    ['web', 'tsconfig.configs.json'],
  ]
  await Promise.all(
    projetos.map(async ([pasta, projeto]) => {
      // skipLibCheck desligado para enxergar os .d.ts do projeto; erros de node_modules são descartados.
      const args = ['-p', projeto, '--noEmit', '--pretty', 'false', '--skipLibCheck', 'false']
      const r = await rodar(naRaiz(pasta, 'node_modules/typescript/bin/tsc'), args, naRaiz(pasta))
      let linhas = 0
      for (const linha of r.saida.split('\n')) {
        const m = linha.match(/^(?:(.+?)\(\d+,\d+\): )?error (TS\d+: .*)$/)
        if (!m) continue
        linhas++
        if (m[1]?.includes('node_modules/')) continue
        acusar('G1', m[1] ? relativo(naRaiz(pasta, m[1])) : `${pasta}/${projeto}`, m[2])
      }
      if (r.codigo !== 0 && linhas === 0) conferirQuebra('G1', `${pasta}/${projeto}`, violacoes.length, r)
    }),
  )
}

// ---------- G2, G5, B1 e B3 ----------

const REGRA_DO_LINT = {
  'balcao/process-env-so-em-config': 'G5',
  'balcao/import-meta-env-so-em-config': 'G5',
  'balcao/sem-endereco-fixo': 'B1',
  'balcao/sem-supressao': 'B3',
}

async function lint() {
  const args = ['--config', naRaiz('harness/eslint.config.mjs'), '--format', 'json', 'api', 'web']
  const antes = violacoes.length
  const r = await rodar(naRaiz('harness/node_modules/eslint/bin/eslint.js'), args)
  const arquivos = lerJson(r.saida)
  if (!arquivos) return conferirQuebra('G2', 'harness/eslint.config.mjs', violacoes.length, { ...r, codigo: r.codigo || 1 })
  // Warning conta como erro.
  for (const { filePath, messages } of arquivos) {
    for (const m of messages) acusar(REGRA_DO_LINT[m.ruleId] ?? 'G2', relativo(filePath), `${m.line}: ${m.message}`)
  }
  if (arquivos.every((a) => a.messages.length === 0)) conferirQuebra('G2', 'harness/eslint.config.mjs', antes, r)
}

// ---------- G3 ----------

async function testes() {
  // Sem outputFile, o Vitest 5 grava o relatório dentro de api/ e não escreve nada na saída.
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-g3-'))
  const relatorio = path.join(pasta, 'resultado.json')
  const args = ['run', '--reporter=json', `--outputFile=${relatorio}`, '--allowOnly=false']
  const r = await rodar(naRaiz('api/node_modules/vitest/vitest.mjs'), args, naRaiz('api'))
  const resultado = fs.existsSync(relatorio) ? lerJson(fs.readFileSync(relatorio, 'utf8')) : null
  fs.rmSync(pasta, { recursive: true, force: true })
  // Sem relatório não há prova de que os testes rodaram, mesmo com código 0.
  if (!resultado) return conferirQuebra('G3', 'api/vitest.config.mts', violacoes.length, { ...r, codigo: 1 })
  let achou = 0
  const falhar = (arquivo, detalhe) => {
    achou++
    acusar('G3', relativo(arquivo), detalhe)
  }
  for (const arquivo of resultado.testResults) {
    const ruins = arquivo.assertionResults.filter((t) => t.status !== 'passed')
    for (const t of ruins) falhar(arquivo.name, `${t.fullName}: ${t.status === 'failed' ? t.failureMessages[0] : 'teste pulado'}`)
    if (arquivo.status !== 'passed' && ruins.length === 0) falhar(arquivo.name, arquivo.message || 'o arquivo não rodou')
  }
  // Erro fora de um teste (ex.: promise rejeitada depois do fim) só aparece no stderr.
  if (r.codigo !== 0 && achou === 0) {
    const origens = new Set([...r.erro.matchAll(/src\/[\w./-]+\.test\.ts/g)].map((m) => m[0]))
    for (const origem of origens) falhar(naRaiz('api', origem), 'erro fora de um teste')
  }
  if (r.codigo !== 0 && achou === 0) conferirQuebra('G3', 'api/vitest.config.mts', violacoes.length, r)
}

// ---------- G4, G6, G7, G8, G9 e B2 ----------

async function arquitetura() {
  const alvos = ['api', 'web'].flatMap((pasta) =>
    fs
      .readdirSync(naRaiz(pasta), { withFileTypes: true })
      .filter((item) => !['node_modules', 'dist'].includes(item.name))
      .filter((item) => item.isDirectory() || /\.[cm]?[jt]sx?$/.test(item.name))
      .map((item) => `${pasta}/${item.name}`),
  )
  const args = ['--config', naRaiz('harness/dependencias.config.cjs'), '--output-type', 'json', ...alvos]
  const r = await rodar(naRaiz('harness/node_modules/dependency-cruiser/bin/dependency-cruiser.mjs'), args)
  const resumo = lerJson(r.saida)?.summary
  // Sem o TypeScript à mão, o cruiser ignora os .ts em silêncio e "passa".
  if (!resumo || resumo.totalCruised < 10) {
    return conferirQuebra('G9', 'harness/dependencias.config.cjs', violacoes.length, { ...r, codigo: 1 })
  }
  const { forbidden } = createRequire(import.meta.url)(naRaiz('harness/dependencias.config.cjs'))
  const motivos = Object.fromEntries(forbidden.map((regra) => [regra.name, regra.comment]))
  for (const v of resumo.violations) {
    if (v.rule.name === 'G9') {
      const ciclo = [v.from, ...v.cycle.map((c) => c.name)]
      for (const arquivo of new Set(ciclo)) acusar('G9', arquivo, `import circular: ${ciclo.join(' -> ')}`)
    } else {
      acusar(v.rule.name, v.from, `importa ${v.to} (${motivos[v.rule.name]})`)
    }
  }
}

// ---------- G10 ----------

const TIPO_KNIP = {
  files: 'arquivo sem uso',
  dependencies: 'dependência sem uso',
  devDependencies: 'devDependency sem uso',
  optionalPeerDependencies: 'peer opcional sem declaração',
  exports: 'export sem uso',
  types: 'export de tipo sem uso',
  nsExports: 'export sem uso',
  nsTypes: 'export de tipo sem uso',
  enumMembers: 'membro de enum sem uso',
  namespaceMembers: 'membro de namespace sem uso',
  duplicates: 'export duplicado',
}

const CODIGO = /\.[cm]?[jt]sx?$/

function arquivosDe(pasta) {
  return fs
    .readdirSync(naRaiz(pasta), { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile() && !relativo(item.parentPath).split('/').includes('node_modules'))
    .map((item) => path.join(item.parentPath, item.name))
}

// O que o knip não vê: arquivo que não é código (CSS, JSON, imagem) sem ninguém que o importe, e
// pacote em optionalDependencies ou peerDependencies.
function complementarKnip(pasta) {
  const fontes = [...arquivosDe(pasta).filter((f) => CODIGO.test(f) || /\.(css|html)$/.test(f))]
  const citados = new Set()
  const textos = fontes.map((fonte) => {
    const texto = fs.readFileSync(fonte, 'utf8')
    for (const m of texto.matchAll(/['"(](\.{1,2}\/[^'"()\s]+)['")]/g)) citados.add(path.resolve(path.dirname(fonte), m[1].replace(/\?.*$/, '')))
    return texto
  })
  for (const arquivo of arquivosDe(`${pasta}/src`)) {
    if (!CODIGO.test(arquivo) && !citados.has(arquivo)) acusar('G10', relativo(arquivo), 'arquivo sem uso')
  }
  const pacote = JSON.parse(fs.readFileSync(naRaiz(pasta, 'package.json'), 'utf8'))
  for (const nome of Object.keys({ ...pacote.optionalDependencies, ...pacote.peerDependencies })) {
    const usado = textos.some((t) => [`'${nome}'`, `"${nome}"`, `'${nome}/`, `"${nome}/`].some((trecho) => t.includes(trecho)))
    if (!usado) acusar('G10', `${pasta}/package.json`, `dependência sem uso: ${nome}`)
  }
}

async function codigoMorto() {
  await Promise.all(
    ['api', 'web'].map(async (pasta) => {
      complementarKnip(pasta)
      const args = ['--config', `../harness/knip.${pasta}.json`, '--reporter', 'json', '--no-progress', '--no-config-hints']
      args.push('--include', Object.keys(TIPO_KNIP).filter((t) => t !== 'optionalPeerDependencies').join(','))
      const r = await rodar(naRaiz('harness/node_modules/knip/bin/knip.js'), args, naRaiz(pasta))
      const issues = lerJson(r.saida)?.issues
      let achou = 0
      for (const issue of issues ?? []) {
        for (const [tipo, descricao] of Object.entries(TIPO_KNIP)) {
          for (const item of issue[tipo] ?? []) {
            achou++
            const nome = Array.isArray(item) ? item.map((i) => i.name).join(', ') : item.name
            acusar('G10', `${pasta}/${issue.file}`, tipo === 'files' ? descricao : `${descricao}: ${nome}`)
          }
        }
      }
      if (!issues || (r.codigo !== 0 && achou === 0)) conferirQuebra('G10', `harness/knip.${pasta}.json`, violacoes.length, { ...r, codigo: 1 })
    }),
  )
}

// ---------- B4 ----------

const documentos = async () => conferirDocs(RAIZ, (arquivo, detalhe) => acusar('B4', arquivo, detalhe))

// ---------- execução ----------

const GRUPOS = {
  tipos: ['G1', tipos],
  lint: ['G2 G5 B1 B3', lint],
  testes: ['G3', testes],
  arquitetura: ['G4 G6 G7 G8 G9 B2', arquitetura],
  'codigo-morto': ['G10', codigoMorto],
  documentos: ['B4', documentos],
}

const pedidos = process.argv.slice(2)
const desconhecidos = pedidos.filter((g) => !GRUPOS[g])
if (desconhecidos.length > 0) {
  console.error(`Grupo desconhecido: ${desconhecidos.join(', ')}. Existem: ${Object.keys(GRUPOS).join(', ')}.`)
  process.exit(2)
}
if (['api', 'web', 'harness'].some((pasta) => !fs.existsSync(naRaiz(pasta, 'node_modules')))) {
  console.error('Dependências não instaladas. Rode antes: node scripts/subir.mjs')
  process.exit(2)
}

const escolhidos = pedidos.length > 0 ? pedidos : Object.keys(GRUPOS)
await Promise.all(
  escolhidos.map(async (nome) => {
    const [ids, verificar] = GRUPOS[nome]
    const inicio = Date.now()
    try {
      await verificar()
    } catch (err) {
      acusar(ids.split(' ')[0], 'scripts/gates.mjs', `o grupo ${nome} quebrou: ${err.message}`)
    }
    console.log(`${nome} (${ids}): ${((Date.now() - inicio) / 1000).toFixed(1)}s`)
  }),
)

if (violacoes.length === 0) {
  console.log('\nGates passaram: nenhuma violação.')
  process.exit(0)
}

// Uma linha por violação; repetições do mesmo detalhe no mesmo arquivo saem uma vez só.
const ordem = (id) => (id[0] === 'G' ? 0 : 100) + Number(id.slice(1))
const linhas = new Map()
for (const v of violacoes) linhas.set(`${v.id} ${v.arquivo}${v.detalhe ? ` - ${v.detalhe}` : ''}`, v)
const lista = [...linhas].sort(([a, x], [b, y]) => ordem(x.id) - ordem(y.id) || a.localeCompare(b))
console.log(`\nViolações (${lista.length}):`)
for (const [linha] of lista) console.log(linha)
process.exit(1)
