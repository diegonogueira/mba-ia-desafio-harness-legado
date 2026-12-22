// Regras de camada (G4, G6, G7, G8, G9 e B2), conferidas pelo dependency-cruiser.
const pacote = (nomes) => `(^|/)node_modules/(@types/)?(${nomes})(/|$)|^(${nomes})(/|$)`

const proibir = (name, comment, from, to) => ({ name, comment, severity: 'error', from: { path: from }, to: { path: to } })

module.exports = {
  forbidden: [
    proibir('G4', 'http/ não fala com o banco: peça a um service', '^api/src/http/', `^api/src/repositories/|${pacote('@prisma/client|\\.prisma')}`),
    proibir('G6', 'services/ não conhece o HTTP: lance AppError de domain/errors', '^api/src/services/', `^api/src/http/|${pacote('express|express-serve-static-core|multer')}`),
    {
      ...proibir('G7', 'openai só em api/src/integrations/', '', pacote('openai')),
      from: { pathNot: '^api/src/integrations/' },
    },
    proibir('G8', 'o front declara os próprios tipos', '^web/', '^api/'),
    { name: 'G9', comment: 'import circular', severity: 'error', from: { path: '^(api|web)/src/' }, to: { circular: true } },
    {
      ...proibir('B2', 'só repositories/ fala com o Prisma', '', pacote('@prisma/client|\\.prisma')),
      from: { path: '^api/src/', pathNot: '^api/src/repositories/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Sem isto, `import type` some antes da análise e G4, G6 e G8 deixam passar imports só de tipo.
    tsPreCompilationDeps: true,
    detectJSDocImports: true,
    detectProcessBuiltinModuleCalls: true,
    moduleSystems: ['es6', 'cjs', 'tsd', 'amd'],
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.mts', '.cts', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.json'],
    },
  },
}
