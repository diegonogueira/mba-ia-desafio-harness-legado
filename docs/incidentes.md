# Incidentes

Erros reais de agentes neste repositório e a mudança no harness que impede cada um de se repetir. Errou de um jeito que um
gate, script ou documento evitaria? Mude o harness, commite e registre aqui o hash. A regra B4 confere se o commit existe
no histórico e se mexe no harness.

## 1. A G3 passava sem ler o resultado dos testes

- **Agente:** Claude Code, ao escrever `scripts/gates.mjs`.
- **O que aconteceu:** o agente supôs que o relator JSON do Vitest escrevia na saída. O Vitest 5 grava um arquivo dentro de
  `api/`. O gate não recebia relatório nenhum e, como o código de saída era 0, passava. O arquivo gerado ainda entrou no
  commit da refatoração. O agente só percebeu quando o `git status` apareceu sujo depois de rodar os gates.
- **Mudança:** o relatório vai para uma pasta temporária fora do repositório, e a falta dele virou falha da G3.
- **Commit:** `2541a60`

## 2. A G10 confiava só no knip

- **Agente:** Claude Code, ao configurar o knip.
- **O que aconteceu:** o agente deu a G10 como pronta porque o knip acusava os casos comuns. Um CSS que ninguém importa e
  um pacote em `optionalDependencies` passavam sem aviso.
- **Mudança:** um complemento em `scripts/gates.mjs` cobre os dois casos, e `harness/testar-regras.mjs` planta dezenas de
  variações de cada regra para mostrar esse tipo de buraco.
- **Commit:** `e3140a9`

## 3. A refatoração quebrou os testes de integração com todos os gates verdes

- **Agente:** Claude Code, ao mover as variáveis de ambiente para `.balcao/.env`.
- **O que aconteceu:** a configuração dos testes de integração ainda lia o `.env` antigo, e nenhum teste rodava. Os gates não
  cobrem essa suíte, porque ela exige banco. O agente só descobriu ao rodá-la por conta própria.
- **Mudança:** o `AGENTS.md` manda rodar os testes de integração ao mexer em configuração, repositórios ou Prisma.
- **Commit:** `ed85a11`

## 4. Os gates falhavam num clone que ainda não tinha subido

- **Agente:** Claude Code, ao corrigir o incidente 3.
- **O que aconteceu:** o agente fez `api/vitest.integration.config.mts` lançar um erro se faltasse `.balcao/.env`. O knip
  também lê essa configuração: sem conseguir, acusava os testes de integração como arquivos sem uso. Na máquina do agente,
  com o ambiente no ar, tudo passava. O erro só apareceu em clones novos.
- **Mudança:** a checagem foi para o `global-setup` dos testes, e um comentário na configuração explica por quê.
- **Commit:** `21d8707`
