# Etapa 02 — Modelagem do Banco de Dados

## Objetivo
Planejar e implementar a estrutura real do banco de dados do Novo Açaí Já em PostgreSQL + PostGIS, com migrações versionadas, integridade referencial, valores em centavos, isolamento entre lojas e preservação de snapshots de pedidos.

## Entregas
- `apps/api/package.json` com Prisma 6.19.3 e scripts de validação/migração.
- `apps/api/.env.example` com variáveis de ambiente (sem credenciais reais).
- `apps/api/prisma/schema.prisma` com 75 tabelas e enums.
- 8 migrações SQL versionadas em `apps/api/prisma/migrations/`.
- `apps/api/prisma/seed.sql` com dados de referência idempotentes.
- `apps/api/prisma/tests/schema_integrity_test.sql` com testes de integridade transacionais.
- Documentação do modelo em `docs/BANCO-DE-DADOS.md`.

## Resultado dos Testes
- Migrações aplicadas em banco vazio com `prisma migrate deploy`: sucesso (8/8).
- Segunda execução sem migrações pendentes.
- `prisma migrate status`: banco atualizado.
- `prisma validate` e `prisma generate`: sucesso.
- `prisma migrate diff` entre banco migrado e schema: "No difference detected".
- Seed idempotente: executado duas vezes sem duplicação.
- `schema_integrity_test.sql`: todas as asserções passaram, incluindo:
  - 75 tabelas de domínio e 35 colunas monetárias `BIGINT`;
  - PostGIS ativo e consulta espacial `ST_Covers`;
  - regras de canudo do açaí tradicional e da vitamina;
  - bloqueio de referências cruzadas entre lojas via FKs compostas;
  - snapshots de pedidos imutáveis após alteração de preços do catálogo;
  - GPS permitido somente em entrega ativa com entregador responsável;
  - unicidade parcial de endereço padrão, carrinho ativo, assinatura vigente e evento de pagamento;
  - trigger de `updated_at`.

## Fora do Escopo desta Etapa
- Módulos NestJS, controllers, services, autenticação e APIs.
- Interface web e aplicativo Android.
- Integrações externas reais (pagamentos, mapas/rotas, push).
- Execução de migrações em produção.
