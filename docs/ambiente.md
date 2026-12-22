# Ambiente

## Como as cópias se isolam

`scripts/subir.mjs` deriva um identificador do caminho da raiz. Dele saem:

| Recurso | De cada cópia |
|---|---|
| Postgres | container e volume do projeto Compose `balcao-<id>`, publicado só em 127.0.0.1 |
| Banco | `balcao_<id>` |
| Portas | três, entre 20000 e 29999, testadas antes do uso e guardadas para a próxima subida |
| Anexos | `.balcao/anexos/` |
| Processos | API, worker e front, cada um no próprio grupo de processos |

Tudo o que é desta cópia fica em `.balcao/`, fora do Git. Duas subidas ao mesmo tempo se revezam na escolha das portas.
Se a pasta for copiada com `cp -r`, o estado antigo é ignorado, porque pertence a outro caminho.

## O que a subida faz

1. Confere Node (22.13 ou superior) e Docker.
2. Roda `npm ci` em `api/`, `web/` e `harness/`, só se o lockfile mudou.
3. Ativa o hook de `.githooks/pre-commit`.
4. Sobe o Postgres, gera o cliente do Prisma, aplica as migrations e roda a seed.
5. Inicia API, worker e front e só termina quando os três respondem.

Rodar de novo mantém o que está saudável e religa o que caiu ou mudou de configuração. A seed devolve senha e papel às
três contas e cria os chamados de exemplo que faltarem, sem alterar os que já existem.

## Configuração

- `.balcao/.env` é gerado a cada subida: portas, banco, anexos e endereço da API para o front. Não edite.
- `api/.env` é opcional, para ajustes pessoais como `AI_MODE`. O modelo é `api/.env.example`. O arquivo gerado tem prioridade.

## Suíte caixa-preta

Com o ambiente no ar, use o endereço da API que a subida informou:

```bash
cd blackbox && npm ci && API_URL=<API desta cópia> npm test
```

`node harness/conferir-contrato.mjs` completa a suíte: compara casos de borda (mensagens, cabeçalhos, entradas estranhas)
com as respostas do código original, gravadas em `harness/contrato.json`. Só regrave esse arquivo se a API mudar de propósito.

## Problemas comuns

- **Um serviço não sobe:** o comando mostra o fim do log. O log inteiro está em `.balcao/logs/`.
- **Quero o banco do zero:** `node scripts/derrubar.mjs --limpar` e suba de novo.
- **Vou apagar a worktree:** rode antes `node scripts/derrubar.mjs --limpar`, dentro dela. Sem isso, o container e o volume ficam órfãos.
