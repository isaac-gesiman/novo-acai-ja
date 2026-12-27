# Etapa 08 — Funcionários e entregadores vinculados às lojas (Prompt 07)

## Objetivo
Implementar no backend o gerenciamento real de funcionários e entregadores vinculados às lojas, com convites, aceite, permissões individuais por loja, isolamento multiloja, auditoria e bloqueios de segurança.

## O que foi implementado

### Funcionários por loja
- Convite de usuário existente por e-mail (`POST /api/stores/:storeId/members/invite`), com vínculo em `store_members` com status `invited`.
- Aceite/recusa do convite pelo próprio usuário (`GET/POST /api/users/me/store-invitations...`), ativando o vínculo somente após aceite.
- Cadastro de funcionário com conta individual pela loja (`POST /api/stores/:storeId/members/register`), com e-mail próprio, senha própria e papel global `store_employee`.
- Definição e alteração de permissões individuais por loja (`PATCH /api/stores/:storeId/members/:memberId/permissions`), com função individual por membro quando necessário.
- Desativação/reativação/remoção de vínculo (`PATCH/DELETE /api/stores/:storeId/members/:memberId`), com revogação imediata do acesso pelo `StoreAccessGuard`.
- Histórico de atividades da loja (`GET /api/stores/:storeId/activity-history`) baseado em `audit_logs`.

### Permissões e bloqueios
- Permissões de loja continuam granulares (42 permissões no total, 24 de escopo de loja).
- Funcionário recebe apenas permissões explicitamente configuradas; permissões administrativas/financeiras exclusivas (`STORE_ADMIN_ONLY_PERMISSIONS`) não podem ser atribuídas a funcionários.
- Permissões sensíveis explícitas (ex.: `store_finance.view`, `store_reports.view`, preparo/aceite/gestão de catálogo) só entram quando o lojista concede.
- Funcionário não pode alterar o próprio nível de acesso, não pode alterar a própria função e não pode remover o próprio vínculo.
- Acesso financeiro/bancário/assinatura/configurações administrativas permanece restrito ao perfil administrativo da loja (ou superadmin com permissão global), validado no servidor.

### Isolamento por loja
- Toda operação exige `storeId` da rota e passa por `StoreAccessGuard` + `StoreAccessService`.
- Funcionário atua apenas na loja vinculada e ativa; tentativas cross-loja retornam 403/404 conforme o caso e geram auditoria.
- Múltiplos vínculos do mesmo usuário em lojas diferentes são independentes (permissões e status por loja).

### Entregadores vinculados
- Loja pode consultar vinculados (`GET /api/stores/:storeId/couriers`), convidar/solicitar vínculo (`POST /api/stores/:storeId/couriers/invite`) e consultar histórico de entregas da loja (`GET /api/stores/:storeId/deliveries/history`).
- Convite de vínculo cria `store_couriers` com status `invited`; o entregador aceita/recusa em `/api/couriers/me/store-invitations`.
- Loja só pode convidar entregador com cadastro aprovado pela plataforma; loja não aprova documentos legais.
- Aceite do entregador só ativa quando o entregador está aprovado na plataforma e a loja está aprovada/habilitada.
- Loja pode suspender/reativar vínculo ativo, cancelar convite pendente ou remover vínculo; vínculo removido exige novo convite aceito.
- Entregador consulta lojas autorizadas (`GET /api/couriers/me/stores`) e só acessa ofertas/entregas/histórico/ganhos/detalhes de lojas com vínculo ativo, respeitando `work_mode` (`platform`, `store_exclusive`, `both`).

## Migração
- `20261223000200_store_team_and_courier_links`: adiciona o valor `invited` ao enum `store_courier_status`.

## Endpoints principais
- Lojista/equipe: `/api/stores/:storeId/members`, `/invite`, `/register`, `/:memberId`, `/:memberId/permissions`, `/activity-history`, `/roles`.
- Lojista/entregadores: `/api/stores/:storeId/couriers`, `/couriers/invite`, `/couriers/:linkId/status`, `/couriers/:linkId`, `/deliveries`, `/deliveries/history`.
- Funcionário: `/api/users/me/store-invitations`, `/accept`, `/decline`.
- Entregador: `/api/couriers/me/stores`, `/api/couriers/me/store-invitations`, `/accept`, `/decline`.

## Testes executados
- `npm run typecheck` — OK.
- `npm run build` — OK.
- `npx prisma validate` — OK.
- `npx prisma migrate status` — OK (14 migrações, banco atualizado).
- `npx prisma migrate diff --from-url ... --to-schema-datamodel ... --script` — vazio (sem diferença).
- `npx prisma db execute --file prisma/seed.sql --schema prisma/schema.prisma` — OK.
- `schema_integrity_test.sql` — OK (transação rollback).
- `npm test -- --testPathPattern=store-team` — OK (3 testes).
- `npm test` — OK (6 suítes, 66 testes).

## Pendências / limites
- Não implementa ofertas de entrega (etapa posterior).
- Não há frontend de gestão de equipe/entregadores (API/backend apenas).
- SMTP/push/credenciais externas continuam pendentes conforme `docs/INTEGRACOES.md`; notificações de convite são registradas in-app.
- O vínculo de entregador não substitui aprovação da plataforma nem validação legal externa de documentos.
