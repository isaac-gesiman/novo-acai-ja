# Continuidade do Projeto Novo Açaí Já

Este arquivo permite que outro agente (ou outro modelo) retome o trabalho sem perder contexto.

## Estado atual (última atualização)
- **Data:** 2026-12-26
- **Etapa concluída:** Etapa 08 — Funcionários e entregadores vinculados às lojas (Prompt 07).
- **Branch/commit:** `main` / `e3248de` (`feat: implementa funcionarios e entregadores vinculados por loja (etapa 08)`), enviado para `origin/main`.
- **Modelo usado nesta etapa:** `opencode/big-pickle` (sessão atual).

## O que foi concluído
- Backend real para equipe por loja: convites, aceite/recusa, cadastro individual de funcionário, permissões individuais por loja, desativação/remoção e histórico de atividades.
- Backend real para entregadores vinculados por loja: convite, aceite/recusa do entregador, suspensão/reativação/cancelamento, histórico de entregas da loja e consulta de lojas autorizadas.
- Isolamento multiloja reforçado no servidor (`StoreAccessGuard`/`StoreAccessService`), bloqueio de autoelevação e bloqueio de permissões administrativas/financeiras exclusivas para funcionários.
- Migração `20261223000200_store_team_and_courier_links` (adiciona `invited` em `store_courier_status`).
- Testes e validações passaram: typecheck, build, Prisma validate/status/diff, seed, `schema_integrity_test.sql`, `npm test` (66/66).

## O que está pendente
- **Próxima etapa do cronograma:** Etapa 09/Prompt seguinte conforme `prompts_novo_acai_ja.md` (não iniciar sem confirmar o prompt/escopo). Não implementar ofertas de entrega fora do escopo definido.
- **Frontend:** inexistente (Etapas 11+). Não expor segredos no cliente quando for implementado.
- **Credenciais externas pendentes (proprietário):** SMTP real, provedor de pagamento/repasse, chaves de mapas/geocodificação/rotas, Firebase Blaze para backend. Não inventar credenciais.
- **Operacional pendente:** rotina de retenção/limpeza de documentos privados e `login_attempts`/sessões expiradas conforme política.

## Arquivos importantes desta etapa
- `apps/api/src/modules/store-panel/*` (equipe, permissões, convites, vínculos de entregadores, histórico)
- `apps/api/src/modules/users/*` (convites de funcionário para o usuário)
- `apps/api/src/modules/couriers/*` (convites/aceite de vínculo por loja e isolamento por loja vinculada)
- `apps/api/src/common/permissions.constants.ts`
- `apps/api/src/modules/access-control/store-access.service.ts`
- `apps/api/prisma/migrations/20261223000200_store_team_and_courier_links/migration.sql`
- `apps/api/test/store-team.e2e-spec.ts`
- `docs/etapas/08-funcionarios-e-entregadores-vinculados.md`

## Como rodar (ambiente local de teste)
- Node: usar instalação do projeto (`C:\Users\isaac\AppData\Roaming\fnm\node-versions\v22.24.0\installation`) e `npm.cmd`/`npx.cmd` no PowerShell.
- PostgreSQL portátil (teste): `C:\Users\isaac\AppData\Local\Temp\opencode\pgportable\pgsql\bin` com dados `C:\Users\isaac\AppData\Local\Temp\opencode\pgdata_acai`, porta `55432`.
- `DATABASE_URL=postgresql://postgres@127.0.0.1:55432/novo_acai_ja_test?schema=public`
- Testes: `npm test` em `apps/api` (E2E truncam `users` CASCADE — usar somente banco de teste).

## Regras para o próximo agente
- Ler `AGENTS.md`, `docs/REGRAS-OBRIGATORIAS.md`, `docs/PROGRESSO.md`, `docs/MODELOS-DO-PROJETO.md` e este arquivo antes de agir.
- Não reimplementar o que já está concluído; confirmar estado com testes.
- Manter validações de segurança no servidor (preço/quantidade/permissão/isolamento/status).
- Atualizar `docs/PROGRESSO.md` e este arquivo ao final de cada etapa; registrar modelo usado.
