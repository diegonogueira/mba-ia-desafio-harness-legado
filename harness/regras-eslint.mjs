// Regras do Balcão. scripts/gates.mjs liga cada uma ao seu ID.

const naoLidoComoMembro = (pai, no) => pai.type !== 'MemberExpression' || pai.object !== no
const nomeDoMembro = (membro) => {
  if (!membro.computed) return membro.property.name
  if (membro.property.type === 'Literal') return String(membro.property.value)
  if (membro.property.type === 'TemplateLiteral' && membro.property.expressions.length === 0) return membro.property.quasis[0].value.cooked
  return null // process[x]: não dá para saber, então conta como env
}
const semParenteses = (no) => {
  let pai = no.parent
  while (['TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression', 'ChainExpression'].includes(pai.type)) {
    no = pai
    pai = no.parent
  }
  return [no, pai]
}

// Acusa a leitura de env a partir de um nó que vale `process` ou `import.meta`:
// .env, ['env'], const { env } = x, e também guardar o objeto inteiro em outro nome.
function leEnv(original) {
  const [no, pai] = semParenteses(original)
  if (pai.type === 'ExpressionStatement') return false
  if (pai.type === 'UnaryExpression' && pai.operator === 'typeof') return false
  if (pai.type === 'VariableDeclarator' && pai.init === no && pai.id.type === 'ObjectPattern') {
    return pai.id.properties.some((p) => p.type === 'RestElement' || p.computed || (p.key.name ?? p.key.value) === 'env')
  }
  if (naoLidoComoMembro(pai, no)) return true
  const nome = nomeDoMembro(pai)
  return nome === null || nome === 'env'
}

const processEnv = {
  meta: { type: 'problem', schema: [], messages: { env: 'process.env só em api/src/config/. Importe `env` de config/env.' } },
  create(context) {
    const acusar = (node) => context.report({ node, messageId: 'env' })
    return {
      'Program:exit'(programa) {
        const escopo = context.sourceCode.getScope(programa)
        const conferir = (ref) => {
          if (ref.isRead() && leEnv(ref.identifier)) acusar(ref.identifier)
        }
        // process global: sem declaração no arquivo.
        for (const ref of [...escopo.through, ...escopo.references]) {
          if (ref.identifier.name === 'process' && !ref.resolved?.defs.length) conferir(ref)
        }
      },
      // globalThis.process e global.process
      MemberExpression(node) {
        if (node.object.type === 'Identifier' && ['globalThis', 'global'].includes(node.object.name)) {
          const nome = nomeDoMembro(node)
          if ((nome === 'process' || nome === null) && leEnv(node)) acusar(node)
        }
      },
      // import { env } from 'process' e import process from 'node:process'
      ImportDeclaration(node) {
        if (!['process', 'node:process'].includes(node.source.value)) return
        for (const item of node.specifiers) {
          if (item.type === 'ImportSpecifier' && (item.imported.name ?? item.imported.value) !== 'default') {
            if ((item.imported.name ?? item.imported.value) === 'env') acusar(item)
            continue
          }
          for (const variavel of context.sourceCode.getDeclaredVariables(item)) {
            for (const ref of variavel.references) if (leEnv(ref.identifier)) acusar(ref.identifier)
          }
        }
      },
      'ExportNamedDeclaration[source], ExportAllDeclaration'(node) {
        if (['process', 'node:process'].includes(node.source.value)) acusar(node)
      },
      // require('process') e import('process') como expressão
      'CallExpression[callee.name="require"], ImportExpression'(node) {
        const alvo = node.type === 'ImportExpression' ? node.source : node.arguments[0]
        if (['process', 'node:process'].includes(alvo?.value)) acusar(node)
      },
    }
  },
}

const importMetaEnv = {
  meta: { type: 'problem', schema: [], messages: { env: 'import.meta.env só em web/src/config/. Importe de config/env.' } },
  create(context) {
    return {
      MetaProperty(node) {
        if (node.meta.name === 'import' && leEnv(node)) context.report({ node, messageId: 'env' })
      },
    }
  },
}

const ENDERECO = /(?:\blocalhost|\b127\.0\.0\.1|\b0\.0\.0\.0|\[::1?\]):\d|^\/(?:var\/)?tmp(?:\/|$)/i

const semEnderecoFixo = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { fixo: 'Endereço fixo "{{valor}}": com duas cópias no ar, ele aponta para a cópia errada. Leia de config/env.' },
  },
  create(context) {
    const conferir = (node, valor) => {
      if (ENDERECO.test(valor)) context.report({ node, messageId: 'fixo', data: { valor } })
    }
    return {
      Literal: (node) => typeof node.value === 'string' && conferir(node, node.value),
      TemplateElement: (node) => conferir(node, node.value.cooked ?? ''),
    }
  },
}

const SUPRESSAO = /eslint-(?:disable|enable)|@ts-(?:ignore|expect-error|nocheck)|(?:^|\s|\*)@(?:public|beta|alpha|internal|alias|lintignore|knipignore)\b/

const semSupressao = {
  meta: {
    type: 'problem',
    schema: [],
    messages: { supressao: 'Comentário que cala um gate ("{{achado}}"). Corrija a violação em vez de escondê-la.' },
  },
  create(context) {
    return {
      Program() {
        for (const comentario of context.sourceCode.getAllComments()) {
          const achado = comentario.value.match(SUPRESSAO)
          if (achado) context.report({ loc: comentario.loc, messageId: 'supressao', data: { achado: achado[0].trim() } })
        }
      },
    }
  },
}

export default {
  rules: {
    'process-env-so-em-config': processEnv,
    'import-meta-env-so-em-config': importMetaEnv,
    'sem-endereco-fixo': semEnderecoFixo,
    'sem-supressao': semSupressao,
  },
}
