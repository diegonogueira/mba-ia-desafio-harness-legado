# Arquitetura

## Camadas da API

```
main.ts, jobs/triage-worker.ts   entradas (processos separados)
  container.ts                   cria repositórios e services
  http/                          Express: rotas, autenticação e tradução de erros
    services/                    regras de negócio
      repositories/              Prisma
      integrations/              OpenAI e o modo fake
        domain/                  tipos e erros
        config/                  variáveis de ambiente
```

Cada camada importa só as que estão abaixo dela. `container.ts` é usado apenas pelas entradas.

## Caminho de uma requisição

1. `api/src/main.ts` chama `createApp(services)`, de `api/src/http/app.ts`.
2. A rota extrai usuário, parâmetros e corpo e chama um service. Ela não valida regra de negócio.
3. O service valida, consulta repositórios e, se algo estiver errado, lança `AppError(código, mensagem)`.
4. `api/src/http/errors.ts` traduz o código em status e monta `{"error", "message"}`.

## Onde pôr código novo

- **Rota:** em `api/src/http/routes/`, numa fábrica que recebe o service, registrada em `api/src/http/app.ts`.
- **Código de erro:** em `api/src/domain/errors.ts`. O TypeScript obriga a dar um status a ele em `api/src/http/errors.ts`.
- **Consulta ao banco:** um método na interface e na classe do repositório. O service recebe o repositório no construtor.
- **Teste unitário:** ao lado do código, com o sufixo `.test.ts`, com repositórios falsos e sem banco.
- **Variável de ambiente:** no schema de `api/src/config/env.ts`. Se for um endereço, sem valor padrão, e gravada por `scripts/lib/copia.mjs`.

## Front

`web/src/api/` faz as chamadas e declara os tipos; `web/src/pages/` são as telas; `web/src/config/env.ts` tem o endereço da API.
Os tipos do front repetem os da API de propósito: o contrato entre os dois é o HTTP, não o código.
