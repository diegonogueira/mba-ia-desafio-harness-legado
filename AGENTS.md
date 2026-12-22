# Balcão: guia para agentes

Central de chamados: API (Express + Prisma), worker de triagem e front (React + Vite). A IA roda em modo fake.
Este arquivo é um índice. Abra o documento de detalhe só quando a tarefa pedir.

## Comandos (na raiz)

| Para | Rode |
|---|---|
| Subir tudo, ou religar o que caiu | `node scripts/subir.mjs` |
| Derrubar esta cópia (guarda os dados) | `node scripts/derrubar.mjs` |
| Derrubar e apagar banco e anexos | `node scripts/derrubar.mjs --limpar` |
| Todos os gates | `node scripts/gates.mjs` |
| Só alguns grupos | `node scripts/gates.mjs tipos lint` |
| Testes de integração (com o ambiente no ar) | `cd api && npm run test:integration` |

- A subida informa os endereços desta cópia. Nunca suponha porta: leia a saída ou `.balcao/.env`.
- API, worker e front recarregam sozinhos quando o código muda. Logs em `.balcao/logs/`.
- Outras cópias podem estar no ar. Não encerre processos nem containers à mão: use `node scripts/derrubar.mjs`.

## Contas da seed

- admin: `admin@balcao.dev` / `Admin@123`
- atendente: `agente@balcao.dev` / `Agente@123`
- cliente: `cliente@balcao.dev` / `Cliente@123`

## Regras de camada (os gates barram)

- `api/src/http/` fala só com services: nunca com repositórios nem com o Prisma (G4).
- `api/src/services/` não conhece Express, multer nem `api/src/http/`: lance `AppError` de `api/src/domain/errors.ts` (G6).
- `api/src/repositories/` é o único lugar com `@prisma/client` (B2); `api/src/integrations/`, o único com `openai` (G7).
- Variável de ambiente só em `api/src/config/` e `web/src/config/` (G5), sem endereço fixo como padrão (B1).
- `web/` não importa nada de `api/`, nem tipo (G8).
- Service novo: receba as dependências no construtor e ligue tudo em `api/src/container.ts`.

## Antes de dizer que terminou

1. `node scripts/gates.mjs` passa. Corrija a causa: comentário de supressão também é violação (B3).
2. Mexeu na API: rotas, corpos, status e códigos de erro não mudam. Com o ambiente no ar, rode `node harness/conferir-contrato.mjs`
   e a suíte de `blackbox/` (como rodar: `docs/ambiente.md`).
3. Mexeu em `api/src/config/`, `api/src/repositories/` ou `api/prisma/`: rode também os testes de integração.
4. Mexeu em `harness/` ou `scripts/gates.mjs`: commite e rode `node harness/testar-regras.mjs`.
5. Errou de um jeito que um gate, script ou documento evitaria: mude o harness e registre em `docs/incidentes.md`.

## Onde está o detalhe

- `docs/ambiente.md`: isolamento das cópias, portas, configuração, caixa-preta e problemas comuns.
- `docs/arquitetura.md`: camadas, caminho de uma requisição e onde pôr código novo.
- `docs/gates.md`: cada regra, a ferramenta dela, como corrigir e como testar os gates.
- `docs/incidentes.md`: erros de agentes e o que mudou por causa deles.
