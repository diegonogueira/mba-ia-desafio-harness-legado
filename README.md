# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano, atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

Este fork entrega o harness do desafio [Balcão: domando um legado para agentes](ENUNCIADO.md): várias cópias do projeto rodam ao mesmo tempo, um comando de gates barra o desvio e a documentação só cita o que existe.

## Como rodar

**Pré-requisitos:** Linux ou macOS, Git, Docker com `docker compose` e Node.js LTS (22.13 ou superior). Não precisa de chave de IA.

Na raiz do projeto, um comando sobe tudo:

```bash
node scripts/subir.mjs
```

Ele instala as dependências, cria o banco, aplica as migrations, carrega a seed, ativa o hook do Git e deixa API, worker e front no ar. No fim, informa os endereços desta cópia. Eles mudam de uma cópia para outra:

```
Balcão no ar:
  Front:   http://localhost:27522
  API:     http://localhost:27521
  Banco:   balcao_fb488880 (postgresql://balcao:balcao@localhost:27520/balcao_fb488880)
  Anexos:  /caminho/da/copia/.balcao/anexos
  Logs:    /caminho/da/copia/.balcao/logs
```

Pode rodar de novo a qualquer momento, sem derrubar antes. Para derrubar só esta cópia:

```bash
node scripts/derrubar.mjs
```

O banco e os anexos ficam guardados para a próxima subida. Com `--limpar`, são apagados.

Para rodar todos os gates (precisa das dependências que a subida instala):

```bash
node scripts/gates.mjs
```

Para uma segunda cópia ao mesmo tempo, crie uma worktree e suba dentro dela:

```bash
git worktree add ../copia-b
cd ../copia-b && node scripts/subir.mjs
```

A suíte caixa-preta recebe o endereço da API que a subida informou:

```bash
cd blackbox && npm ci && API_URL=<API desta cópia> npm test
```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

O comando roda todas as verificações, mesmo que uma falhe, e termina com uma linha por violação: o ID da regra, o arquivo e o motivo. O hook `.githooks/pre-commit` roda as mesmas verificações, incluindo tipo e lint, antes de cada commit.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | tsc |
| G2 | Lint sem erro nem warning, com variável sem uso e `any` proibidos | ESLint + typescript-eslint |
| G3 | Testes unitários da API rodam e passam | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem repositórios | dependency-cruiser |
| G5 | `process.env` e `import.meta.env` só em config | regra própria do ESLint |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa `api/` | dependency-cruiser |
| G9 | Nenhum import circular | dependency-cruiser |
| G10 | Nenhum arquivo, export ou dependência sem uso | knip, com complemento próprio |
| **B1** | Nenhum endereço fixo no código, nem como valor padrão | regra própria do ESLint |
| **B2** | Prisma só em `api/src/repositories/` | dependency-cruiser |
| **B3** | Nenhum comentário que cala um gate | regra própria do ESLint |
| **B4** | Comandos, caminhos e commits citados na documentação existem | `harness/conferir-docs.mjs` |

### Exemplos de violação das regras próprias

Os exemplos de B1 a B4 estão em `kit-gates/violacoes/`, no formato do kit. Com o `git status` limpo, cada comando planta o exemplo, roda os gates, confere a linha e desfaz:

```bash
bash kit-gates/verificar.sh . "node scripts/gates.mjs" B1
bash kit-gates/verificar.sh . "node scripts/gates.mjs" B2
bash kit-gates/verificar.sh . "node scripts/gates.mjs" B3
bash kit-gates/verificar.sh . "node scripts/gates.mjs" B4
```

O resultado esperado é `barrada`. A motivação de cada regra está em [docs/gates.md](docs/gates.md). Para testar dezenas de variações das regras de uma vez, rode `node harness/testar-regras.mjs`.

## Decisões

### Como as cópias foram isoladas

- Um identificador, derivado do caminho da pasta, dá nome ao banco e ao projeto Compose. Cada cópia tem o próprio Postgres, o que torna a derrubada simples e sem risco para as outras.
- As portas ficam entre 20000 e 29999, são testadas antes do uso e valem para as próximas subidas. Uma trava impede que duas subidas simultâneas escolham a mesma.
- Os endereços saem de um único arquivo gerado, `.balcao/.env`, lido por API, worker e front. Nenhum deles tem valor padrão: se faltar, o processo para, em vez de usar a cópia errada.
- Os scripts usam só Node, sem dependências, para rodar igual em Linux e macOS.

Detalhes em [docs/ambiente.md](docs/ambiente.md).

### Como as violações que já existiam foram corrigidas

Os gates foram escritos primeiro, e a saída deles guiou a correção. Nada foi suprimido nem excluído.

- **G4, G6 e G7:** as rotas viraram fábricas que recebem services, e `api/src/container.ts` monta tudo. Os services lançam um erro só com código; a camada HTTP escolhe o status. A sugestão de resposta deixou de duplicar a chamada à OpenAI.
- **G5 e B1:** as variáveis passaram para `api/src/config/env.ts` e `web/src/config/env.ts`.
- **G8:** o front declara os próprios tipos.
- **G9:** a função que ligava os dois services foi para `api/src/domain/ticket-ref.ts`.
- **G10:** saíram `lodash`, `axios`, o cálculo de SLA antigo e os exports sem uso.
- **B2:** o worker, ainda um processo separado, usa um service de triagem e os repositórios.

O comportamento foi comparado com o do código original: a suíte caixa-preta passa sem alteração, e 78 respostas de casos de borda, gravadas antes da refatoração, saíram iguais (`node harness/conferir-contrato.mjs`, com o ambiente no ar).

### O que mudou na documentação para agentes

- O `AGENTS.md` é um índice curto, e o detalhe fica em `docs/`. O `CLAUDE.md` só aponta para ele.
- Saíram as regras falsas (pastas e scripts que não existem), as que pioravam o código (`any` para destravar) e as que derrubariam outra cópia (`kill -9` na porta).
- O que dava para conferir por máquina virou gate, inclusive a própria documentação (B4).

## Incidentes

Os erros cometidos por agentes neste trabalho, e a mudança no harness que cada um provocou, estão em [docs/incidentes.md](docs/incidentes.md).
