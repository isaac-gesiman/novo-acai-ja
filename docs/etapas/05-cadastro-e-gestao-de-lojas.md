# Etapa 05 — Cadastro e Gerenciamento de Lojas

## Objetivo
Implementar o fluxo completo de cadastro, análise administrativa, aprovação, suspensão, reativação, gestão pelo proprietário, início do período de teste de 30 dias após aprovação e bloqueio de pedidos para lojas não aprovadas.

## Estados do Cadastro (`store_status`)
- **`pending` (`PENDING`):** Cadastro recebido, aguardando início da análise administrativa. Não recebe pedidos nem inicia período de teste.
- **`under_review` (`UNDER_REVIEW`):** Cadastro em análise pela equipe administrativa ou com correções solicitadas pendentes de reenvio. Não recebe pedidos nem inicia período de teste.
- **`approved` (`APPROVED`):** Loja aprovada pela administração. Inicia o período de teste gratuito de 30 dias (`subscriptions` em `trialing`) e pode receber pedidos quando habilitada (`is_enabled = true`).
- **`rejected` (`REJECTED`):** Cadastro rejeitado com motivo e eventuais correções solicitadas visíveis ao proprietário. Não recebe pedidos.
- **`suspended` (`SUSPENDED`):** Loja suspensa administrativamente (`is_enabled = false`). Impedida de receber novos pedidos enquanto a suspensão estiver ativa, preservando os pedidos já existentes.

## Endpoints Criados
| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/api/stores/register` | Público | Cadastro completo de nova loja com criação da conta do responsável (`store_admin`), endereço (GPS opcional), horários, configurações e consentimentos LGPD |
| POST | `/api/stores/register-authenticated` | Autenticado | Cadastro de nova loja vinculado a usuário já existente |
| GET | `/api/stores/public` | Público | Lista apenas lojas aprovadas e habilitadas |
| GET | `/api/stores/public/:slug` | Público | Detalhes públicos de loja aprovada e habilitada |
| GET | `/api/stores/media/:category/:fileName` | Público | Serve logos e capas validados em armazenamento público |
| GET | `/api/stores/my` | Autenticado | Lista lojas do proprietário/membro com estado, motivo de rejeição e correções |
| GET | `/api/stores/:storeId` | `stores.manage_own` | Detalhes completos da loja no painel do proprietário |
| PATCH | `/api/stores/:storeId` | `stores.manage_own` | Atualiza dados da loja; alterações cadastrais sensíveis em loja aprovada disparam nova análise (`under_review`) |
| POST | `/api/stores/:storeId/resubmit` | `stores.manage_own` | Reenvia loja rejeitada/em correção para análise (`pending`) |
| POST | `/api/stores/:storeId/logo` | `stores.manage_own` | Upload de logo (validação de magic bytes JPEG/PNG/WebP, máx. 5 MB) |
| POST | `/api/stores/:storeId/cover` | `stores.manage_own` | Upload de capa (validação de magic bytes JPEG/PNG/WebP, máx. 5 MB) |
| GET | `/api/stores/:storeId/approval-history` | `stores.manage_own` | Histórico de decisões e alterações de aprovação da loja |
| GET | `/api/admin/stores` | `stores.approve` | Listagem administrativa com busca e filtro por estado |
| GET | `/api/admin/stores/:storeId` | `stores.approve` | Detalhes completos da loja para conferência administrativa |
| GET | `/api/admin/stores/:storeId/approval-history` | `stores.approve` | Histórico completo de aprovação da loja |
| POST | `/api/admin/stores/:storeId/review` | `stores.approve` | Move loja `pending` para `under_review` |
| POST | `/api/admin/stores/:storeId/approve` | `stores.approve` | Aprova loja, habilita recebimento de pedidos e inicia trial de 30 dias em `subscriptions` |
| POST | `/api/admin/stores/:storeId/reject` | `stores.approve` | Rejeita cadastro com motivo obrigatório e notas de correção |
| POST | `/api/admin/stores/:storeId/request-corrections` | `stores.approve` | Solicita correções mantendo/movendo para `under_review` |
| POST | `/api/admin/stores/:storeId/suspend` | `stores.approve` | Suspende loja aprovada com motivo obrigatório e bloqueia novos pedidos |
| POST | `/api/admin/stores/:storeId/reactivate` | `stores.approve` | Reativa loja suspensa para `approved` |
| POST | `/api/orders/stores/:storeId/eligibility` | `orders.read_own` | Verifica no servidor se a loja está aprovada e habilitada para receber pedidos |

## Tabelas Utilizadas
- `stores`, `store_registration_requests`, `store_addresses`, `store_settings`, `store_opening_hours`, `store_approval_history`
- `users`, `user_roles`, `consents`
- `subscriptions`, `subscription_plans`, `subscription_history`
- `notifications`, `admin_records`, `audit_logs`

## Testes Executados
- `npx prisma migrate deploy` (11 migrações, incluindo `20261222001100_store_onboarding_and_approval`).
- `npm run typecheck` e `npm run build`: aprovados.
- `npm test` (`auth.e2e-spec.ts`, `security.e2e-spec.ts`, `stores.e2e-spec.ts`): **36/36 testes E2E aprovados** (3 suítes), cobrindo todos os 14 cenários obrigatórios da Etapa 05.

## Pendências
- Despacho externo dos eventos de notificação (e-mail/push/WebSocket) será conectado na Etapa 13 (os registros já são gravados em `notifications`).
- Cobrança e renovação completa das assinaturas após o trial de 30 dias serão implementadas na etapa de pagamentos e assinaturas.
- Interface web do formulário e painéis será implementada na Etapa 11.
