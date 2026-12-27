# Progresso do Desenvolvimento — Novo Açaí Já

## Resumo das Etapas
- **Etapa 00 — Preparação e Organização:** Concluída.
- **Etapa 01 — Definição da Arquitetura:** Concluída.
- **Etapa 02 — Modelagem do Banco de Dados:** Concluída.
- **Etapa 03 — Autenticação e Gerenciamento de Usuários:** Concluída.
- **Etapa 04 — Autorização, Isolamento e Auditoria:** Concluída.
- **Etapa 05 — Cadastro e Gerenciamento de Lojas:** Concluída.
- **Etapa 06 — Cadastro, Documentação e Aprovação de Entregadores:** Concluída.
- **Etapa 07 — Catálogo e Ingredientes:** Concluída.
- **Etapa 08 - Funcion?rios e entregadores vinculados ?s lojas:** Conclu?da.
- **Etapas 09 a 15:** Pendentes.

## Detalhamento

### Etapa 00 — Preparação e Organização (Concluída)
- Análise inicial do repositório (`prompts_novo_acai_ja.md` e `assets/`).
- Criação da documentação permanente (`AGENTS.md` e `docs/`).
- `assets/LogoNovoAcaiJa.jpeg` presente no repositório local.

### Etapa 01 — Definição da Arquitetura (Concluída)
- Definição da stack (NestJS, PostgreSQL + PostGIS, Prisma, Redis/BullMQ, React + Vite + Tailwind, Leaflet/OSM, Capacitor).
- Documentação da estrutura de pastas, separação de 21 módulos de domínio, fluxos de comunicação, segurança, armazenamento e estratégia de testes em `docs/ARQUITETURA.md`.
- Registro das decisões em `docs/DECISOES-TECNICAS.md`.
- **Testes executados:** Nenhum (etapa documental/arquitetural; nenhum módulo funcional foi iniciado).

### Etapa 02 — Modelagem do Banco de Dados (Concluída)
- Criada a base do backend em `apps/api/` com `package.json`, Prisma 6.19.3, `.env.example` e `.gitignore` na raiz.
- Implementado o modelo relacional completo em PostgreSQL 17 + PostGIS: **75 tabelas de domínio** e tipos enumerados, cobrindo usuários/permissões/LGPD, clientes, lojas/equipe/finanças, entregadores, catálogo/ingredientes/personalizador, carrinho/pedidos/cupons, entregas/geolocalização, pagamentos/assinaturas, notificações/avaliações/auditoria.
- Criadas **8 migrações SQL versionadas** em `apps/api/prisma/migrations/` (extensões e enums; identidade e clientes; lojas e entregadores; catálogo e personalizador; carrinho, pedidos e entregas; pagamentos e assinaturas; recursos complementares e auditoria; triggers e integridade).
- Gerado e validado `apps/api/prisma/schema.prisma` a partir do banco migrado, com `prisma validate`, `prisma generate` e `prisma migrate diff` sem divergências.
- Implementado isolamento entre lojas no banco por `store_id` obrigatório e FKs compostas `(id, store_id)` nas tabelas de loja.
- Implementados valores monetários em centavos (`BIGINT`), `CHECK` constraints de regras de negócio, índices únicos parciais, índices GIST PostGIS e triggers de `updated_at`, imutabilidade de snapshots/históricos de pedidos e bloqueio de GPS fora de entrega ativa.
- Criado seed idempotente `apps/api/prisma/seed.sql` com papéis, permissões, categorias de ingredientes e planos mensal/anual (5000/50000 centavos, 30 dias de teste).
- Criado teste SQL `apps/api/prisma/tests/schema_integrity_test.sql`.
- Documentação atualizada: `docs/BANCO-DE-DADOS.md`, `docs/DECISOES-TECNICAS.md` e `docs/etapas/02-banco-de-dados.md`.
- **Testes executados (todos aprovados):**
  - `prisma migrate deploy` em banco vazio (8 migrações aplicadas); segunda execução sem pendências.
  - `prisma migrate status`: banco atualizado.
  - `prisma validate` e `prisma generate`: sucesso.
  - `prisma migrate diff`: "No difference detected".
  - Seed executado duas vezes sem duplicação (5 papéis, 24 permissões, 48 vínculos, 10 categorias, 2 planos).
  - `schema_integrity_test.sql`: 75 tabelas, 35 colunas monetárias em `BIGINT`, PostGIS ativo, regras de canudo, FKs entre lojas, snapshots imutáveis, GPS em entrega ativa, unicidade parcial e `updated_at`.
- **Ambiente de teste:** PostgreSQL 17.10 portátil + PostGIS 3.7.0 em pasta temporária (não versionada), Node.js 22.24.0 e Prisma 6.19.3. Nenhum banco de produção foi acessado ou alterado.

### Etapa 03 — Autenticação e Gerenciamento de Usuários (Concluída)
- Implementada a aplicação NestJS 11 em `apps/api/src/` com prefixo global `api`, configuração validada por ambiente, `helmet`, CORS restrito, `ValidationPipe` global (`whitelist` e `forbidNonWhitelisted`), filtro global de exceções e `@nestjs/throttler`.
- Implementados os módulos `auth`, `users`, `mail`, `audit`, `health` e `prisma`, com guard global de JWT e guard de permissões (`@Public`, `@CurrentUser`, `@RequirePermissions`).
- Criada a migração `20261222000900_auth_hardening`: alinhamento dos slugs dos papéis (`super_admin`, `store_admin`, `store_employee`, `courier`, `customer`), colunas `users.avatar_url` e `users.password_changed_at`, tabelas `email_change_tokens` e `login_attempts` (total de **77 tabelas de domínio**, **9 migrações**).
- Atualizados `schema.prisma`, `seed.sql` (5 papéis, **25 permissões** incluindo `roles.manage`, **49 vínculos**) e `schema_integrity_test.sql`; `prisma migrate diff` sem divergências.
- Implementados: cadastro de cliente com consentimentos LGPD versionados e hash Argon2id; login com JWT de acesso curto + refresh token opaco rotativo com hash SHA-256 e revogação de família em caso de reutilização; logout e logout de todas as sessões; recuperação de senha com token de uso único e expiração; alteração de e-mail com verificação no novo endereço; atualização de nome/telefone/foto; alteração de senha; solicitação de encerramento de conta; listagem administrativa, atribuição de múltiplos perfis e alteração de status com proteção do último `SUPER_ADMIN` ativo.
- Implementadas proteções contra força bruta (bloqueio por e-mail e por IP com registro em `login_attempts`), mensagens genéricas em login/recuperação, auditoria em `audit_logs` sem exposição de senhas/tokens e script `npm run auth:bootstrap-admin` baseado em variáveis de ambiente.
- Criado teste E2E `apps/api/test/auth.e2e-spec.ts` com 24 cenários contra PostgreSQL real e documentação em `docs/etapas/03-autenticacao.md`, além de atualizações em `docs/BANCO-DE-DADOS.md`, `docs/DECISOES-TECNICAS.md`, `docs/INTEGRACOES.md`, `docs/ARQUITETURA.md` e `.env.example`.
- **Testes executados (todos aprovados):**
  - `prisma migrate deploy` (9 migrações), `prisma validate`, `prisma generate`, `prisma migrate diff` sem diferenças.
  - `schema_integrity_test.sql`: 77 tabelas, PostGIS ativo, regras e triggers preservados.
  - `npm run typecheck` e `npm run build`: sucesso.
  - `npm run test:auth`: 24/24 testes E2E aprovados (cadastro válido/inválido/duplicado, login correto/incorreto, sessão, rotação, reutilização, logout, expiração, bloqueio por tentativas, recuperação de senha e token expirado, perfil, senha, e-mail, encerramento, autorização, perfis múltiplos, proteção do último superadmin, suspensão e validações).
  - `npm run auth:bootstrap-admin`: criação de superadministrador validada em banco de teste.
- **Ambiente de teste:** PostgreSQL 17.10 + PostGIS 3.7.0 portátil em pasta temporária (não versionada), Node.js 22.24.0. Nenhum banco de produção foi acessado ou alterado.

### Etapa 04 — Autorização, Isolamento e Auditoria (Concluída)
- Criada a migração `20261222001000_authorization_audit_hardening` (10 migrações no total): colunas `result` e `reason` em `audit_logs`, 17 novas permissões granulares (42 no total) e restrição do papel global `store_employee`.
- Implementados os módulos `access-control`, `store-panel`, `couriers`, `customer-orders` e `storage`, além do `StoreAccessGuard` global e `@RequireStorePermission(...)`.
- Garantido isolamento multiloja no servidor (vínculo e `store_id` obrigatórios), bloqueio automático de permissões financeiras/administrativas exclusivas para `STORE_EMPLOYEE`, isolamento de entregas/ofertas de `COURIER` e de pedidos de `CUSTOMER`.
- Implementado `PrivateStorageService` e download autenticado/autorizado de documentos privados (`GET /api/couriers/documents/:documentId/download`) sem URL pública permanente.
- Auditoria imutável em `audit_logs` com resultado (`success`, `denied`, `failure`), motivo e sanitização de segredos.
- Corrigida asserção de ordem cronológica no teste de auditoria em `apps/api/test/security.e2e-spec.ts` e documentada a etapa em `docs/etapas/04-autorizacao-e-auditoria.md`.
- **Testes executados (todos aprovados):**
  - `prisma migrate deploy` (10 migrações), `seed.sql` e `schema_integrity_test.sql`: sucesso.
  - `npm run typecheck` e `npm run build`: sucesso.
  - `npm test` (`auth.e2e-spec.ts` + `security.e2e-spec.ts`): **33/33 testes E2E aprovados** (2 suítes) contra PostgreSQL 17.12 + PostGIS 3.7.0 portátil.

### Etapa 05 — Cadastro e Gerenciamento de Lojas (Concluída)
- Criada a migração `20261222001100_store_onboarding_and_approval` (11 migrações no total): adição de `under_review` em `store_status`, colunas `whatsapp`, `responsible_name` e `correction_notes` em `stores`, `location` opcional em `store_addresses` e `action` em `store_approval_history`.
- Implementados os módulos `stores` (`StoresController`, `AdminStoresController`, `StoresService`) e `notifications` (`NotificationsService`), além de `PublicMediaService` em `storage` e validação de CPF/CNPJ/CEP em `common/utils/document.util.ts`.
- Implementado cadastro público e autenticado de lojas com validação de documentos, endereço manual sem GPS obrigatório, horários, configurações e upload validado (magic bytes) de logo e capa.
- Implementado painel administrativo (`/api/admin/stores/...`) para listar, buscar, filtrar, colocar em análise, aprovar (iniciando trial gratuito de 30 dias em `subscriptions`), rejeitar com motivo, solicitar correções, suspender e reativar, com registro em `store_approval_history`, `admin_records`, `audit_logs` e `notifications`.
- Implementado bloqueio no servidor de pedidos para lojas não aprovadas ou suspensas (`StoresService.assertStoreCanReceiveOrders` e `POST /api/orders/stores/:storeId/eligibility`).
- Documentada a etapa em `docs/etapas/05-cadastro-e-gestao-de-lojas.md`.
- **Testes executados (todos aprovados):**
  - `prisma validate`, `prisma migrate deploy` (11 migrações), `prisma generate` e `prisma migrate diff` sem divergências.
  - `npm run typecheck` e `npm run build`: sucesso.
  - `npm test` (`auth.e2e-spec.ts`, `security.e2e-spec.ts`, `stores.e2e-spec.ts`): **36/36 testes E2E aprovados** (3 suítes) contra PostgreSQL 17.12 + PostGIS 3.7.0 portátil.

### Etapa 06 — Cadastro, Documentação e Aprovação de Entregadores (Concluída)
- Criada a migração `20261222001200_courier_onboarding_and_approval` (12 migrações no total): estado `under_review` em `courier_status`; em `courier_profiles`, `whatsapp`, `birth_date`, `address` (JSONB), `work_mode` (`platform`, `store_exclusive`, `both`), `correction_notes`, `motofrete_compliance` (JSONB), `cnh_number`/`cnh_category` opcionais no cadastro inicial e regra de banco que impede `is_online`/`is_available` fora do estado `approved`; `action` em `courier_approval_history`.
- Reescrito o módulo `couriers` (`CouriersController`, `AdminCouriersController`, `CouriersService`) com cadastro público e vínculo a conta existente, validação de idade/CNH/categoria/validade/placa/CPF/telefone, modalidades de atuação e vínculo com lojas aprovadas.
- Documentos privados: no cadastro inicial são aceitos apenas **CNH** e **foto de perfil** (PDF/JPEG/PNG com validação de base64, magic bytes e limite de 5 MB), gravados via `PrivateStorageService` com `retention_until` de 5 anos e `expires_at` da CNH; `storage_key` nunca é exposto. Download somente autenticado (titular ou revisor com `courier_documents.review`), com auditoria e cabeçalhos `Cache-Control: private, no-store`, `nosniff` e `attachment`.
- Requisitos de motofrete (Lei 12.009/2009 e Resolução CONTRAN 1.020/2025) tratados como declarações em `motofrete_compliance` e exigidos na aprovação: CNH A/AB, 2 anos de categoria A, observação EAR, curso especializado, autorização municipal e placa.
- Fluxo administrativo em `/api/admin/couriers` (`couriers.approve`): listagem/busca, detalhe, análise (`under_review`), verificação de documentos, aprovação, rejeição com motivo, solicitação de correções, suspensão, reativação, histórico e vínculo/desvínculo de lojas; toda decisão registra responsável, data, estado anterior, novo estado e motivo em `courier_approval_history`, `admin_records` e `audit_logs`, com notificação em `notifications`.
- Painel do entregador: perfil e atualização de dados permitidos, situação de aprovação e pendências, disponibilidade online/offline separada da aprovação, reenvio, ofertas (listar, aceitar, recusar), entrega atual com etapas, lista/detalhe de entregas, ganhos, histórico, avaliações, documentos e dados de recebimento mascarados.
- Bloqueios no servidor: não aprovado não pode ficar online nem receber/responser ofertas; suspenso não pode ficar online nem aceitar ofertas existentes; entregador `store_exclusive` (ou com vínculo ativo) não acessa ofertas/entregas de loja não vinculada (retorno `404` auditado); aceite de oferta atribui a entrega, registra `delivery_assignments`/`delivery_status_history` e cancela outras ofertas pendentes.
- Documentada a etapa em `docs/etapas/06-cadastro-aprovacao-entregadores.md` e atualizados `docs/BANCO-DE-DADOS.md`, `docs/DECISOES-TECNICAS.md`, `docs/ARQUITETURA.md` e `docs/INTEGRACOES.md`.
- Endurecida a proteção contra exposição de credenciais: `.gitignore` ampliado (envs, chaves, certificados, credenciais, dumps, uploads privados, logs e builds), API sem `X-Powered-By`, respostas com `Cache-Control: no-store`/`Pragma: no-cache` e testes garantindo que senha/hash não aparecem em respostas de cadastro, login ou perfil. Observação: o repositório ainda não tem frontend; as regras de F12 (campo `type="password"`, sem credenciais no HTML/JS, token fora de `localStorage`) estão registradas em `docs/ARQUITETURA.md` para a Etapa 11.
- **Testes executados (todos aprovados):**
  - `prisma validate`, `prisma migrate deploy` (12 migrações), `prisma generate` e `prisma migrate diff` sem divergências.
  - `seed.sql` e `schema_integrity_test.sql` no banco de teste: 5 papéis, 42 permissões, 80 vínculos.
  - `npm run typecheck` e `npm run build`: sucesso.
  - `npm test` (`auth.e2e-spec.ts`, `security.e2e-spec.ts`, `stores.e2e-spec.ts`, `couriers.e2e-spec.ts`): **51/51 testes E2E aprovados** (4 suítes), incluindo os 15 cenários de entregadores (cadastro válido, cadastro incompleto, documento ausente, documento inválido, aprovação, rejeição, correção, suspensão, reativação, não aprovado tentando ficar online, suspenso tentando receber oferta, entregador próprio acessando outra loja e proteção de documentos privados).

### Etapa 07 — Catálogo e Ingredientes (Concluída)
- Criada a migração `20261223000100_ingredient_variants` (13 migrações no total): tabela `ingredient_variants` com chave minúscula, preço adicional em centavos, textura, disponibilidade, unicidade por ingrediente, FK composta por loja e trigger de atualização; total de **78 tabelas**.
- Implementado o módulo `catalog` (`CatalogModule`, `CatalogService`, `CatalogConfigService`, controllers público/loja/produtos e DTOs validados) integrado ao `AppModule`.
- Catálogo de referência gerado por `apps/api/scripts/generate-catalog-reference.js` a partir de `manifesto.json` + `variantes.json`: **143 ingredientes, 213 variantes, 10 categorias, 4 modelos de produto e 9 tamanhos sugeridos**. A importação cria itens inativos/indisponíveis com preço zero e `allergens: []`, é idempotente, aceita `slugs` opcionais e não sobrescreve a configuração da loja.
- Entregues CRUDs e regras de servidor para categorias de produto, ingredientes (alergênicos declarados pela loja, sem inferência por marca), variantes de ingredientes, produtos (canudo/mistura por tipo), tamanhos com preços em centavos e padrão único, variações de produto, vínculos produto-ingrediente, etapas/grupos/opções de personalização, vínculos de grupos ao produto e limites por tamanho.
- Entregue catálogo público (`/api/catalog/reference`, `/api/catalog/ingredient-categories` e `/api/stores/public/:slug/catalog`), expondo apenas loja aprovada, habilitada e não excluída e itens ativos/disponíveis, sem dados internos.
- Aplicado isolamento por loja com retorno `404` e auditoria `security.cross_store_access_denied`; permissões granulares de leitura/gerenciamento e negações auditadas; mutações registradas em `audit_logs`; exclusões protegidas para recursos em uso.
- Documentação atualizada: `docs/etapas/07-catalogo-e-ingredientes.md`, `docs/BANCO-DE-DADOS.md`, `docs/DECISOES-TECNICAS.md`, `docs/ARQUITETURA.md`, `docs/ASSETS.md` e `docs/INTEGRACOES.md`.
- **Testes executados (todos aprovados):**
  - `prisma migrate status` (13 migrações), `prisma migrate diff` sem diferenças, `seed.sql` (5 papéis, 42 permissões, 80 vínculos, 10 categorias) e `schema_integrity_test.sql` (78 tabelas, incluindo testes de `ingredient_variants`).
  - `npm run typecheck` e `npm run build`: sucesso.
  - `npm test`: **63/63 testes E2E aprovados** em 5 suítes, incluindo 12 cenários de `catalog.e2e-spec.ts`.
- **Pendências:** montador visual/frontend (Prompt 07 / Etapa 11), fotos reais de marcas somente com autorização e revisão de direitos; credenciais/Firebase Blaze continuam sob responsabilidade do proprietário.

### Etapa 08 - Funcion?rios e entregadores vinculados ?s lojas (Conclu?da)
- Criada a migra??o `20261223000200_store_team_and_courier_links` (14 migra??es no total): adiciona `invited` ao enum `store_courier_status` para convites de v?nculo de entregador pr?prio com aceite.
- Backend real de equipe por loja: convite por e-mail (`/stores/:storeId/members/invite`), cadastro individual (`/members/register`), altera??o de fun??o/status, permiss?es individuais (`/members/:memberId/permissions`), remo??o e hist?rico (`/activity-history`).
- Convites de funcion?rio exigem aceite do pr?prio usu?rio (`/users/me/store-invitations/:memberId/accept|decline`); v?nculo s? ativa ap?s aceite. O fluxo legado `POST /members` tamb?m cria convite pendente.
- Permiss?es administrativas/financeiras exclusivas (`STORE_ADMIN_ONLY_PERMISSIONS`) n?o podem ser atribu?das a funcion?rios; financeiro sens?vel permanece restrito ao perfil administrativo. Funcion?rio n?o altera/remove o pr?prio acesso nem a pr?pria fun??o.
- Isolamento multiloja refor?ado por `StoreAccessGuard` + `StoreAccessService`: membro atua s? na loja vinculada; mesmo usu?rio pode ter v?nculos independentes por loja; cross-loja retorna 403/404 e ? auditado.
- Entregadores vinculados: consulta, convite, suspens?o/reativa??o/cancelamento, remo??o e hist?rico de entregas da loja. Loja s? convida entregador aprovado pela plataforma e n?o aprova documentos legais.
- Entregador aceita/recusa convite em `/couriers/me/store-invitations`; aceite s? ativa com entregador aprovado e loja aprovada/habilitada. V?nculo removido exige novo convite aceito. Entregador consulta lojas autorizadas em `/couriers/me/stores`.
- Bloqueios de ofertas/entregas/hist?rico/ganhos respeitam v?nculo ativo (`store_couriers.status='active'`) e `work_mode`, impedindo acesso a loja n?o autorizada.
- Auditoria em `audit_logs` e notifica??es in-app para convites/decis?es/permiss?es/status.
- **Testes executados (todos aprovados):**
  - `npm run typecheck`, `npm run build`.
  - `prisma validate`, `prisma migrate status` (14), `prisma migrate diff --from-url/--to-schema-datamodel` (vazio), seed, `schema_integrity_test.sql`.
  - `npm test`: **66/66 testes E2E aprovados** (6 su?tes), incluindo `store-team.e2e-spec.ts` (3 cen?rios: convite/aceite/permiss?es/revoga??o/bloqueio financeiro/cross-loja/autoeleva??o; m?ltiplos v?nculos independentes; v?nculo de entregador com aprova??o da plataforma, aceite, isolamento, suspens?o, desvincula??o e reconvite).

### Publicação inicial — Firebase Hosting (página estática)
- Configurado o projeto Firebase `novo-acai-ja` (`.firebaserc`, `firebase.json`) com Hosting público em `https://novo-acai-ja.web.app`.
- Publicada pagina estática de apresentacao em `firebase-public/` (pt-BR, logo oficial, identidade roxa, `404.html`), sem JavaScript, formularios, login, senha, chaves ou credenciais.
- Cabeçalhos de segurança aplicados no Hosting: CSP com `script-src 'none'`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e `Cache-Control` sem armazenamento para HTML/CSS.
- Documentado em `docs/DEPLOY-FIREBASE.md`. API NestJS, PostgreSQL e documentos privados ainda não estao hospedados em nuvem (dependem de Cloud Functions/Cloud Run, Cloud SQL e Cloud Storage, com plano Blaze e credenciais do proprietario).

## Pendências
- Implementar os módulos de negócio das próximas etapas (personalizador visual, geolocalização, pedidos/entrega, pagamentos/assinaturas, administração, frontend web, Android, notificações, design/SEO, testes finais e implantação).
- Definir e configurar `DATABASE_URL` do ambiente real do proprietário antes de executar migrações fora do ambiente local.
- Configurar SMTP real para envio de e-mails transacionais em produção (credenciais pendentes em `docs/INTEGRACOES.md`); em desenvolvimento/teste os e-mails vão para caixa de saída JSON local.
- Definir política de retenção/limpeza de `login_attempts`, sessões expiradas, `courier_locations` e documentos privados de entregadores (o prazo já é gravado em `retention_until`/`expires_at`, mas falta rotina automática de exclusão), além de rotina de backup/restauração.
- Validar externamente CNH/observação EAR e autorização municipal de motofrete junto aos órgãos competentes e definir o provedor de pagamentos para repasses/recebimentos de entregadores (ver `docs/INTEGRACOES.md`).
- Avaliar habilitação de RLS nas tabelas com `store_id` junto com a implementação dos módulos de negócio e guards por loja.
- Obter credenciais externas quando as etapas de pagamentos, mapas/rotas e push forem iniciadas (ver `docs/INTEGRACOES.md`).
