// Identidade, estado e processos desta cópia do repositório.
// Só módulos do Node: este arquivo roda antes de qualquer npm ci.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

export const RAIZ = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'))
export const PASTA = path.join(RAIZ, '.balcao')
export const ANEXOS = path.join(PASTA, 'anexos')
export const LOGS = path.join(PASTA, 'logs')
const ARQUIVO_ENV = path.join(PASTA, '.env')
const ARQUIVO_ESTADO = path.join(PASTA, 'estado.json')

export const resumo = (texto) => createHash('sha256').update(texto).digest('hex')
export const ID = resumo(RAIZ).slice(0, 8)
export const PROJETO = `balcao-${ID}`
export const BANCO = `balcao_${ID}`

export class Falha extends Error {}
export const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---------- estado ----------

// Um estado copiado de outra pasta (cp -r) apontaria para os processos dela: é descartado.
export function lerEstado() {
  try {
    const estado = JSON.parse(fs.readFileSync(ARQUIVO_ESTADO, 'utf8'))
    if (estado.raiz === RAIZ) return estado
  } catch {
    // sem estado: primeira subida
  }
  return { raiz: RAIZ, portas: {}, processos: {} }
}

export function gravarEstado(estado) {
  fs.mkdirSync(PASTA, { recursive: true })
  fs.writeFileSync(ARQUIVO_ESTADO, `${JSON.stringify(estado, null, 2)}\n`)
}

// ---------- travas ----------

const vivo = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

async function travar(arquivo, aviso) {
  let avisou = false
  for (;;) {
    try {
      fs.writeFileSync(arquivo, String(process.pid), { flag: 'wx' })
      break
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
    }
    let dono = NaN
    try {
      dono = Number(fs.readFileSync(arquivo, 'utf8'))
      // Arquivo vazio por muito tempo: quem criou morreu antes de escrever o PID.
      if (!dono && Date.now() - fs.statSync(arquivo).mtimeMs < 5000) dono = process.pid
    } catch {
      continue
    }
    if (!dono || !vivo(dono)) {
      fs.rmSync(arquivo, { force: true })
      continue
    }
    if (!avisou) console.log(aviso)
    avisou = true
    await dormir(300)
  }
  const soltar = () => fs.rmSync(arquivo, { force: true })
  process.once('exit', soltar)
  return () => {
    process.removeListener('exit', soltar)
    soltar()
  }
}

export function travarCopia() {
  fs.mkdirSync(PASTA, { recursive: true })
  return travar(path.join(PASTA, 'trava'), 'Outro comando de subir ou derrubar está rodando nesta cópia. Esperando...')
}

// Vale para todas as cópias da máquina: entre escolher uma porta livre e ocupá-la,
// nenhuma outra subida pode escolher a mesma.
export function travarPortas() {
  const usuario = os.userInfo().uid
  return travar(path.join(os.tmpdir(), `balcao-portas-${usuario}.trava`), 'Outra cópia está subindo. Esperando a vez...')
}

// ---------- portas ----------

function podeOcupar(porta, host) {
  return new Promise((ok) => {
    const servidor = net.createServer()
    servidor.once('error', (err) => ok(err.code === 'EADDRNOTAVAIL' || err.code === 'EAFNOSUPPORT'))
    servidor.listen({ port: porta, host, exclusive: true }, () => servidor.close(() => ok(true)))
  })
}

// Testa cada endereço em separado: no macOS dá para ocupar :: com 127.0.0.1 já em uso.
export async function portaLivre(porta) {
  for (const host of ['127.0.0.1', '::1', '0.0.0.0', '::']) {
    if (!(await podeOcupar(porta, host))) return false
  }
  return true
}

const PRIMEIRA = 20000
const FAIXA = 10000 // abaixo das portas efêmeras do Linux (32768) e do macOS (49152)

export async function escolherPorta(salva, deslocamento, evitar = []) {
  const inicio = (parseInt(ID, 16) % (FAIXA / 10)) * 10 + deslocamento
  const candidatas = salva ? [salva] : []
  for (let i = 0; i < 500; i++) candidatas.push(PRIMEIRA + ((inicio + i * 10) % FAIXA))
  for (const porta of candidatas) {
    if (!evitar.includes(porta) && (await portaLivre(porta))) return porta
  }
  throw new Falha(`Nenhuma porta livre entre ${PRIMEIRA} e ${PRIMEIRA + FAIXA - 1}.`)
}

// ---------- configuração ----------

export function gravarAmbiente(portas) {
  const banco = (nome) => `postgresql://balcao:balcao@localhost:${portas.banco}/${nome}`
  const ambiente = {
    DATABASE_URL: banco(BANCO),
    DATABASE_URL_TEST: banco(`${BANCO}_test`),
    PORT: String(portas.api),
    UPLOAD_DIR: ANEXOS,
    WEB_ORIGIN: `http://localhost:${portas.front}`,
    WEB_PORT: String(portas.front),
    VITE_API_URL: `http://localhost:${portas.api}`,
  }
  const linhas = Object.entries(ambiente).map(([chave, valor]) => `${chave}="${valor}"`)
  const texto = `# Gerado por scripts/subir.mjs. Não edite: ajustes pessoais vão em api/.env.\n${linhas.join('\n')}\n`
  // Só escreve se mudou, porque o Vite reinicia quando este arquivo muda.
  if (!fs.existsSync(ARQUIVO_ENV) || fs.readFileSync(ARQUIVO_ENV, 'utf8') !== texto) fs.writeFileSync(ARQUIVO_ENV, texto)
  return ambiente
}

// O gerado vence api/.env: um .env antigo, com a porta 5432, não pode ligar duas cópias.
export function ambienteDosProcessos(ambiente) {
  const arquivo = path.join(RAIZ, 'api', '.env')
  const pessoal = fs.existsSync(arquivo) ? parseEnv(fs.readFileSync(arquivo, 'utf8')) : {}
  return { ...pessoal, ...ambiente }
}

// ---------- comandos ----------

export function executar(comando, args, { cwd = RAIZ, env = {}, titulo } = {}) {
  return new Promise((ok, erro) => {
    const filho = spawn(comando, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
    let saida = ''
    filho.stdout.on('data', (d) => (saida += d))
    filho.stderr.on('data', (d) => (saida += d))
    filho.once('error', erro)
    filho.once('close', (codigo) => {
      if (codigo === 0) return ok(saida)
      erro(new Falha(`${titulo || [comando, ...args].join(' ')} falhou:\n${saida.trim().split('\n').slice(-40).join('\n')}`))
    })
  })
}

export function compose(args, portaBanco = 0) {
  return executar('docker', ['compose', '-p', PROJETO, '-f', path.join(RAIZ, 'docker-compose.yml'), ...args], {
    env: { BALCAO_BANCO: BANCO, BALCAO_PORTA_BANCO: String(portaBanco) },
    titulo: `docker compose ${args[0]}`,
  })
}

export function conferirDocker() {
  if (spawnSync('docker', ['compose', 'version'], { stdio: 'ignore' }).status !== 0) {
    throw new Falha('Preciso do Docker com o plugin compose ("docker compose version" falhou).')
  }
  if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
    throw new Falha('O Docker não está respondendo. Abra o Docker e rode de novo.')
  }
}

// ---------- processos ----------

// Cada serviço é líder de um grupo de processos. O PID salvo pode ter sido reaproveitado pelo
// sistema, então um processo só conta como nosso se a linha de comando cita a raiz desta cópia.
export function processosDoGrupo(pid) {
  if (!pid) return []
  const lista = execFileSync('ps', ['-A', '-ww', '-o', 'pgid=,command='], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  const doGrupo = lista
    .split('\n')
    .map((linha) => linha.match(/^\s*(\d+)\s+(.*)$/))
    .filter((m) => m && Number(m[1]) === pid)
    .map((m) => m[2])
  return doGrupo.some((comando) => comando.includes(`${RAIZ}/`)) ? doGrupo : []
}

export function iniciar(nome, args, { cwd, env }) {
  fs.mkdirSync(LOGS, { recursive: true })
  const log = fs.openSync(path.join(LOGS, `${nome}.log`), 'w')
  const filho = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    detached: true,
    stdio: ['ignore', log, log],
  })
  filho.unref()
  fs.closeSync(log)
  return filho.pid
}

export async function encerrar(pid) {
  if (processosDoGrupo(pid).length === 0) return false
  const sinal = (qual) => {
    try {
      process.kill(-pid, qual)
    } catch {
      // o grupo terminou entre a consulta e o sinal
    }
  }
  sinal('SIGTERM')
  for (let i = 0; i < 25; i++) {
    await dormir(200)
    if (processosDoGrupo(pid).length === 0) return true
  }
  sinal('SIGKILL')
  await dormir(200)
  return true
}

export function fimDoLog(nome, linhas = 25) {
  try {
    return fs.readFileSync(path.join(LOGS, `${nome}.log`), 'utf8').trim().split('\n').slice(-linhas).join('\n')
  } catch {
    return '(sem log)'
  }
}

export function relatarFalha(err) {
  console.error(`\nERRO: ${err instanceof Falha ? err.message : err.stack}`)
  process.exit(1)
}
