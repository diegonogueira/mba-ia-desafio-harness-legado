#!/usr/bin/env node
// Sobe o Balcão desta cópia: banco, migrations, seed, API, worker e front.
// Pode rodar quantas vezes quiser. Detalhes em docs/ambiente.md.
import fs from 'node:fs'
import path from 'node:path'
import {
  ambienteDosProcessos, ANEXOS, BANCO, compose, conferirDocker, dormir, encerrar, escolherPorta, executar, Falha,
  fimDoLog, gravarAmbiente, gravarEstado, iniciar, lerEstado, LOGS, processosDoGrupo, RAIZ, relatarFalha, resumo,
  travarCopia, travarPortas,
} from './lib/copia.mjs'

const api = path.join(RAIZ, 'api')
const web = path.join(RAIZ, 'web')
const tsx = path.join(api, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const prisma = path.join(api, 'node_modules', 'prisma', 'build', 'index.js')
const worker = path.join(api, 'src', 'jobs', 'triage-worker.ts')

const SERVICOS = {
  api: { cwd: api, args: [tsx, 'watch', path.join(api, 'src', 'main.ts')] },
  worker: { cwd: api, args: [tsx, 'watch', worker] },
  front: { cwd: web, args: [path.join(web, 'node_modules', 'vite', 'bin', 'vite.js')] },
}

const etapa = (texto) => console.log(`- ${texto}`)

function conferirNode() {
  const [maior, menor] = process.versions.node.split('.').map(Number)
  if (maior < 22 || (maior === 22 && menor < 13)) {
    throw new Falha(`Preciso do Node 22.13 ou superior; este é o ${process.versions.node}.`)
  }
}

async function pararServicos(estado) {
  await Promise.all(Object.values(estado.processos).map((p) => encerrar(p.pid)))
  estado.processos = {}
  gravarEstado(estado)
}

// npm ci respeita o lockfile. A marca evita reinstalar (e derrubar a API) quando nada mudou.
async function instalarDependencias(estado) {
  const pendentes = ['api', 'web', 'harness'].filter((pasta) => {
    const marca = path.join(RAIZ, pasta, 'node_modules', '.balcao-lock')
    const atual = resumo(fs.readFileSync(path.join(RAIZ, pasta, 'package-lock.json'), 'utf8'))
    return !fs.existsSync(marca) || fs.readFileSync(marca, 'utf8') !== atual
  })
  if (pendentes.length === 0) return
  etapa(`instalando dependências: ${pendentes.join(', ')}`)
  await pararServicos(estado)
  await Promise.all(
    pendentes.map(async (pasta) => {
      const cwd = path.join(RAIZ, pasta)
      // NODE_ENV=production no terminal faria o npm pular as devDependencies.
      await executar('npm', ['ci', '--include=dev', '--no-audit', '--no-fund'], { cwd, titulo: `npm ci em ${pasta}/` })
      const lock = fs.readFileSync(path.join(cwd, 'package-lock.json'), 'utf8')
      fs.writeFileSync(path.join(cwd, 'node_modules', '.balcao-lock'), resumo(lock))
    }),
  )
}

async function ativarHook() {
  if (!fs.existsSync(path.join(RAIZ, '.git'))) return etapa('sem .git: o hook de commit não foi ativado')
  // Caminho relativo: o Git o resolve a partir da raiz de cada worktree.
  await executar('git', ['config', 'core.hooksPath', '.githooks'], { titulo: 'ativar o hook do Git' })
}

async function gerarCliente(estado) {
  const marca = path.join(api, 'node_modules', '.balcao-prisma')
  const atual = resumo(fs.readFileSync(path.join(api, 'prisma', 'schema.prisma'), 'utf8'))
  if (fs.existsSync(marca) && fs.readFileSync(marca, 'utf8') === atual) return
  etapa('gerando o cliente do Prisma')
  await pararServicos(estado)
  await executar(process.execPath, [prisma, 'generate'], { cwd: api, titulo: 'prisma generate' })
  fs.writeFileSync(marca, atual)
}

async function portaDoContainer() {
  const saida = await compose(['port', 'banco', '5432']).catch(() => '')
  return Number(saida.trim().split(':').pop()) || 0
}

async function subirBanco(estado) {
  const evitar = []
  for (let tentativa = 1; ; tentativa++) {
    const porta = (await portaDoContainer()) || (await escolherPorta(estado.portas.banco, 0, evitar))
    try {
      await compose(['up', '-d', '--wait'], porta)
      estado.portas.banco = porta
      return gravarEstado(estado)
    } catch (err) {
      // Sem o proxy do Docker, uma porta publicada não aparece como ocupada: só o up descobre.
      if (tentativa === 5 || !/already allocated|address already in use|ports are not available/i.test(err.message)) throw err
      evitar.push(porta)
      await compose(['down'])
    }
  }
}

const responde = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok
  } catch {
    return false
  }
}

function saudavel(nome, estado, ambiente) {
  const grupo = processosDoGrupo(estado.processos[nome]?.pid)
  if (grupo.length === 0) return false
  if (nome === 'api') return responde(`${ambiente.VITE_API_URL}/api/health`)
  if (nome === 'front') return responde(ambiente.WEB_ORIGIN)
  // O tsx watch continua vivo quando o worker quebra: quem conta é o processo filho.
  return grupo.some((c) => c.includes(worker) && !c.includes(' watch ')) && fimDoLog('worker', 1000).includes('worker de triagem rodando')
}

async function esperar(nome, estado, ambiente) {
  const limite = Date.now() + 60000
  while (Date.now() < limite) {
    if (await saudavel(nome, estado, ambiente)) return
    if (processosDoGrupo(estado.processos[nome].pid).length === 0) break
    await dormir(300)
  }
  throw new Falha(`${nome} não subiu. Fim de ${path.join(LOGS, `${nome}.log`)}:\n${fimDoLog(nome)}`)
}

async function subirServicos(estado) {
  // Porta de serviço nosso que está no ar continua valendo; as outras são testadas de novo.
  for (const [nome, deslocamento] of [['api', 1], ['front', 2]]) {
    if (processosDoGrupo(estado.processos[nome]?.pid).length > 0) continue
    estado.portas[nome] = await escolherPorta(estado.portas[nome], deslocamento, Object.values({ ...estado.portas, [nome]: 0 }))
  }
  const ambiente = gravarAmbiente(estado.portas)
  const env = ambienteDosProcessos(ambiente)
  const configuracao = resumo(JSON.stringify(env))
  await executar(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: api, env, titulo: 'prisma migrate deploy' })
  await executar(process.execPath, [tsx, path.join(api, 'prisma', 'seed.ts')], { cwd: api, env, titulo: 'seed' })
  etapa('banco migrado e seed carregada')

  await Promise.all(
    Object.entries(SERVICOS).map(async ([nome, servico]) => {
      const atual = estado.processos[nome]
      if (atual?.configuracao === configuracao && (await saudavel(nome, estado, ambiente))) return etapa(`${nome} já estava no ar`)
      await encerrar(atual?.pid)
      estado.processos[nome] = { pid: iniciar(nome, servico.args, { cwd: servico.cwd, env }), configuracao }
      gravarEstado(estado)
      await esperar(nome, estado, ambiente)
      etapa(`${nome} no ar`)
    }),
  )
  return ambiente
}

async function main() {
  conferirNode()
  conferirDocker()
  await travarCopia()
  const estado = lerEstado()
  console.log(`Subindo o Balcão de ${RAIZ}`)

  await instalarDependencias(estado)
  await ativarHook()
  await gerarCliente(estado)
  fs.mkdirSync(ANEXOS, { recursive: true })

  const soltarPortas = await travarPortas()
  await subirBanco(estado)
  const ambiente = await subirServicos(estado)
  soltarPortas()

  console.log(`
Balcão no ar:
  Front:   ${ambiente.WEB_ORIGIN}
  API:     ${ambiente.VITE_API_URL}
  Banco:   ${BANCO} (${ambiente.DATABASE_URL})
  Anexos:  ${ANEXOS}
  Logs:    ${LOGS}

Derrubar: node scripts/derrubar.mjs`)
}

main().then(() => process.exit(0), relatarFalha)
