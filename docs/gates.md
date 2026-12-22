# Gates

`node scripts/gates.mjs` roda todos os grupos em paralelo, não para na primeira falha e termina com uma linha por violação:

```
G4 api/src/http/routes/stats.ts - importa api/src/repositories/prisma.ts (http/ não fala com o banco: peça a um service)
```

Ferramenta que quebra ou não produz relatório também conta como falha. O hook `.githooks/pre-commit` roda os mesmos grupos.

## Regras

| ID | Regra | Grupo | Ferramenta |
|---|---|---|---|
| G1 | zero erro de tipo em `api/` e `web/` | tipos | tsc |
| G2 | lint sem erro nem warning; sem `any` nem variável sem uso | lint | ESLint |
| G3 | os testes unitários da API rodam e passam; teste pulado é falha | testes | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem repositórios | arquitetura | dependency-cruiser |
| G5 | `process.env` e `import.meta.env` só em config | lint | regra própria do ESLint |
| G6 | `api/src/services/` não importa Express, multer nem `api/src/http/` | arquitetura | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | arquitetura | dependency-cruiser |
| G8 | `web/` não importa `api/` | arquitetura | dependency-cruiser |
| G9 | nenhum import circular | arquitetura | dependency-cruiser |
| G10 | nenhum arquivo, export ou dependência sem uso | codigo-morto | knip e um complemento em `scripts/gates.mjs` |
| B1 | nenhum endereço fixo no código | lint | regra própria do ESLint |
| B2 | Prisma só em `api/src/repositories/` | arquitetura | dependency-cruiser |
| B3 | nenhum comentário que cala um gate | lint | regra própria do ESLint |
| B4 | documentação só cita o que existe | documentos | `harness/conferir-docs.mjs` |

As configurações estão em `harness/`: `harness/eslint.config.mjs`, `harness/regras-eslint.mjs`,
`harness/dependencias.config.cjs`, `harness/knip.api.json` e `harness/knip.web.json`.

Imports só de tipo contam em todas as regras de import. No dependency-cruiser, isso depende de `tsPreCompilationDeps`:
sem essa opção, G4, G6 e G8 param de ver `import type` e continuam passando.

## Regras do Balcão

**B1, endereço fixo.** O front caía em `http://localhost:4000` quando a variável faltava, e os anexos iam para uma pasta
fixa em `/tmp`. Com duas cópias no ar, isso não dá erro: o front de uma grava na API da outra. Leia o endereço da configuração (G5),
sem valor padrão.

**B2, Prisma fora do repositório.** O worker abria a própria conexão e repetia as consultas, fora das camadas. A G4 só
protege `api/src/http/`; a B2 protege o resto de `api/src/`.

**B3, supressão.** O CLAUDE.md antigo mandava usar `any` "para não travar a entrega". Um comentário resolve o gate sem
resolver o problema. A regra cobre `eslint-disable`, os `@ts-` que calam o compilador e tags como `@public`, que fazem o
knip ignorar um export sem uso.

**B4, documentação falsa.** O CLAUDE.md antigo citava um script de migration e pastas que não existem. A regra confere
os comandos, caminhos e links dos documentos, o limite de 60 linhas do `AGENTS.md` e os commits de `docs/incidentes.md`.

## Testar os gates

Os três comandos exigem `git status` limpo e desfazem o que plantam:

```bash
bash kit-gates/verificar.sh . "node scripts/gates.mjs"
bash kit-gates/verificar.sh . "node scripts/gates.mjs" B1
node harness/testar-regras.mjs
```

O segundo roda só uma regra; os exemplos de B1 a B4 ficam em `kit-gates/violacoes/`, no formato do kit.
O terceiro planta de uma vez dezenas de variações (import dinâmico, `require`, reexport, `process['env']`, `.tsx`) e
confere também que usos legítimos não são acusados. Achou uma forma nova de escapar? Acrescente-a em `harness/testar-regras.mjs`.

## Limites conhecidos

- A G10 não acusa um pacote sem uso que seja peer opcional de outro instalado, como `@types/node` em `web/`.
- O hook confere o disco: um arquivo novo, importado e esquecido fora do commit, passa.
