// B4: a documentação para agentes não pode citar comando, caminho ou commit que não existe.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const MAXIMO_AGENTS = 60
const GERADOS = ['.balcao', 'api/.env', 'node_modules'] // só existem depois da subida, ou são opcionais

function documentos(raiz) {
  const docs = fs.readdirSync(path.join(raiz, 'docs'), { recursive: true }).map((f) => `docs/${String(f).split(path.sep).join('/')}`)
  return ['AGENTS.md', 'CLAUDE.md', 'README.md', ...docs.filter((f) => f.endsWith('.md'))]
}

// Trechos de código do Markdown, com a linha de cada um.
function trechos(texto) {
  const achados = []
  let bloco = null
  texto.split('\n').forEach((linha, i) => {
    const cerca = linha.match(/^\s*```(\w*)/)
    if (cerca) bloco = bloco === null ? cerca[1] || 'texto' : null
    else if (bloco === 'bash' || bloco === 'sh') achados.push({ linha: i + 1, codigo: linha.replace(/\s#.*$/, '').trim() })
    else if (bloco === null) for (const m of linha.matchAll(/`([^`]+)`/g)) achados.push({ linha: i + 1, codigo: m[1].trim() })
  })
  return achados.filter((a) => a.codigo)
}

export function conferirDocs(raiz, acusar) {
  const existe = (base, alvo) => {
    const limpo = alvo.replace(/:\d+$/, '').replace(/\/?\*.*$/, '')
    if (GERADOS.some((g) => limpo === g || limpo.startsWith(`${g}/`))) return true
    return [raiz, base].some((b) => fs.existsSync(path.join(b, limpo)))
  }

  function conferirComando(codigo) {
    let pasta = raiz
    for (const parte of codigo.split(/\s*(?:&&|;|\|)\s*/)) {
      const [comando, ...args] = parte.replace(/^(?:[A-Z_]+=\S+\s+)+/, '').split(/\s+/)
      const alvo = args.find((a) => !a.startsWith('-'))
      if (parte.includes('<') && ['cd', 'node', 'bash'].includes(comando) && alvo?.includes('<')) return null
      if (comando === 'cd' && alvo) {
        // Uma pasta fora do repositório (outra worktree) não dá para conferir.
        if (alvo.startsWith('..') && pasta === raiz) return null
        pasta = path.resolve(pasta, alvo)
        if (!fs.existsSync(pasta)) return `a pasta ${alvo} não existe`
      }
      if (['node', 'bash', 'sh'].includes(comando) && alvo && !fs.existsSync(path.join(pasta, alvo))) return `${alvo} não existe`
      if (comando === 'npm') {
        const script = args[0] === 'run' ? args[1] : ['test', 'start'].includes(args[0]) ? args[0] : null
        if (!script) continue
        const pacote = path.join(pasta, 'package.json')
        const scripts = fs.existsSync(pacote) ? JSON.parse(fs.readFileSync(pacote, 'utf8')).scripts : null
        if (!scripts?.[script]) return `"npm ${args.join(' ')}" não existe em ${path.relative(raiz, pasta) || 'na raiz'}`
      }
    }
    return null
  }

  for (const doc of documentos(raiz)) {
    const arquivo = path.join(raiz, doc)
    if (!fs.existsSync(arquivo)) {
      acusar(doc, 'o documento não existe')
      continue
    }
    const texto = fs.readFileSync(arquivo, 'utf8')
    const base = path.dirname(arquivo)

    for (const { linha, codigo } of trechos(texto)) {
      const erro = conferirComando(codigo)
      if (erro) acusar(doc, `${linha}: ${erro}`)
      const pareceCaminho = /^\.?[\w-][\w.-]*(?:\/[\w.*:-]*)+$/.test(codigo) || /^[\w.-]+\.(?:md|mjs|cjs|yml|json)$/.test(codigo)
      if (pareceCaminho && !existe(base, codigo)) acusar(doc, `${linha}: o caminho ${codigo} não existe`)
    }
    texto.split('\n').forEach((conteudo, i) => {
      for (const m of conteudo.matchAll(/\]\((?!https?:|#)([^)#]+)[^)]*\)/g)) {
        if (!fs.existsSync(path.join(base, m[1]))) acusar(doc, `${i + 1}: o link ${m[1]} está quebrado`)
      }
    })
  }

  const agents = path.join(raiz, 'AGENTS.md')
  if (fs.existsSync(agents)) {
    const linhas = fs.readFileSync(agents, 'utf8').split('\n').length - 1
    if (linhas > MAXIMO_AGENTS) acusar('AGENTS.md', `tem ${linhas} linhas; o máximo é ${MAXIMO_AGENTS}. Mova o detalhe para docs/`)
  }
  const claude = path.join(raiz, 'CLAUDE.md')
  if (fs.existsSync(claude) && !fs.readFileSync(claude, 'utf8').includes('AGENTS.md')) acusar('CLAUDE.md', 'precisa apontar para o AGENTS.md')

  conferirIncidentes(raiz, acusar)
}

// Cada incidente cita o commit que mudou o harness: ele existe e mexe no harness?
function conferirIncidentes(raiz, acusar) {
  const doc = 'docs/incidentes.md'
  if (!fs.existsSync(path.join(raiz, doc)) || !fs.existsSync(path.join(raiz, '.git'))) return
  const git = (...args) => execFileSync('git', args, { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') return
  const HARNESS = /^(?:scripts|harness|\.githooks|docs|kit-gates)\/|^(?:AGENTS|CLAUDE)\.md$|tsconfig[\w.]*\.json$|vitest[\w.]*config\.mts$/
  for (const entrada of fs.readFileSync(path.join(raiz, doc), 'utf8').split(/^## /m).slice(1)) {
    const titulo = entrada.split('\n')[0]
    const hashes = [...entrada.matchAll(/`([0-9a-f]{7,40})`/g)].map((m) => m[1])
    if (hashes.length === 0) acusar(doc, `"${titulo}" não cita o commit da mudança`)
    for (const hash of hashes) {
      try {
        git('merge-base', '--is-ancestor', hash, 'HEAD')
        const arquivos = git('show', '--name-only', '--format=', hash).trim().split('\n')
        if (!arquivos.some((a) => HARNESS.test(a))) acusar(doc, `"${titulo}": o commit ${hash} não mexe no harness`)
      } catch {
        acusar(doc, `"${titulo}": o commit ${hash} não está no histórico`)
      }
    }
  }
}
