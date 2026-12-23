# Etapa 04 — Autorização, Isolamento Multiloja e Auditoria

## Objetivo
Implementar a camada de autorização por perfil, isolamento estrito entre lojas no servidor, auditoria imutável com resultado/motivo e proteção de documentos privados no backend do Novo Açaí Já.

## Escopo Implementado
- **Migração 010 (`20261222001000_authorization_audit_hardening`):**
  - Adição das colunas `result` (`success`, `denied`, `failure`) e `reason` em `audit_logs` (mantendo imutabilidade via trigger).
  - Adição de 17 permissões granulares de loja e documentos privados de entregadores (total de **42 permissões** no catálogo).
  - Remoção de permissões financeiras/gerenciais automáticas do papel global `store_employee`, concedendo permissões de loja apenas ao `store_admin` (para distribuição em funções da loja) e ao `super_admin`.
- **Autorização e Isolamento Multiloja (`apps/api/src/modules/access-control/` e `common/guards/store-access.guard.ts`):**
  - `StoreAccessGuard` + `@RequireStorePermission(...)` + `StoreAccessService`: fonte única de verdade no servidor.
  - Nunca confia em `store_id` ou identificadores enviados pelo frontend sem validar o vínculo autenticado do usuário com a loja e a permissão efetiva naquela loja.
  - `SUPER_ADMIN`: acessa conforme permissões globais atribuídas.
  - `STORE_ADMIN`: administra somente as lojas em que é proprietário ou membro administrador ativo.
  - `STORE_EMPLOYEE`: executa apenas as permissões explicitamente configuradas na sua função da loja (`store_roles` / `store_role_permissions`). Permissões exclusivas de administrador (`STORE_ADMIN_ONLY_PERMISSIONS`: dados bancários, configurações financeiras, assinaturas, membros, funções, entregadores da loja, configurações gerais) são sempre bloqueadas para funcionários, mesmo que atribuídas incorretamente na função.
  - `COURIER`: acessa apenas os próprios dados, ofertas elegíveis, entregas atribuídas, ganhos e histórico autorizado (`CouriersController` / `CouriersService`). Entregador vinculado a uma loja não acessa entregas privadas de outras lojas.
  - `CUSTOMER`: acessa apenas os próprios pedidos (`CustomerOrdersController` / `CustomerOrdersService`), dados e perfil.
- **Painel da Loja (`apps/api/src/modules/store-panel/`):**
  - Rotas escopadas por `/api/stores/:storeId/...` para pedidos, produtos, membros, funções, finanças e relatórios, todas protegidas por `@RequireStorePermission(...)` e filtro obrigatório por `store_id` nas consultas ao banco.
- **Proteção de Documentos (`apps/api/src/modules/storage/` e `couriers/`):**
  - `PrivateStorageService` armazena arquivos em diretório privado (`PRIVATE_STORAGE_DIR`, fora de qualquer diretório público), validando chaves contra path traversal.
  - Download exclusivo via endpoint autenticado `GET /api/couriers/documents/:documentId/download` com verificação de titularidade (`courier_documents.read_own` para o próprio entregador) ou permissão administrativa (`courier_documents.review`), cabeçalhos `Cache-Control: private, no-store` e `X-Content-Type-Options: nosniff`.
- **Auditoria (`apps/api/src/modules/audit/`):**
  - Registro de operações sensíveis e tentativas negadas (`security.store_access_denied`, `security.courier_access_denied`, `security.order_access_denied`, `security.document_access_denied`, alterações de funções/membros, ações de loja e acesso a documentos).
  - Sanitização automática (`audit-sanitizer.ts`) para nunca registrar senhas, tokens secretos ou dados completos de cartão.

## Testes Executados
Ambiente: PostgreSQL 17.12 + PostGIS 3.7.0 portátil, Node.js 22.24.0, Prisma 6.19.3.

- `npx prisma migrate deploy`: 10 migrações aplicadas em banco vazio.
- `psql -f prisma/seed.sql`: executado sem erros.
- `psql -f prisma/tests/schema_integrity_test.sql`: aprovado.
- `npm run typecheck` e `npm run build`: sucesso.
- `npm test` (`auth.e2e-spec.ts` + `security.e2e-spec.ts`): **33/33 testes E2E aprovados** (2 suítes), comprovando:
  - cliente não acessa painel da loja;
  - loja A não acessa nem altera dados/pedidos/produtos/relatórios/financeiro/equipe da loja B;
  - funcionário só executa ações autorizadas pelo proprietário e não acessa dados bancários/administração geral nem com tentativa de elevação;
  - entregador não acessa entregas de outro entregador nem de outras lojas;
  - usuário não altera o próprio perfil para administrador;
  - usuário não consulta/baixa documentos privados sem autorização;
  - usuário não acessa pedidos de terceiros alterando IDs;
  - auditoria registra acessos negados e ações sensíveis sem vazar segredos.

## Pendências
- Módulos comerciais completos (cadastro/aprovação de lojas e entregadores, catálogo completo, montador, geolocalização, pedidos/checkout, pagamentos/assinaturas) serão implementados nas próximas etapas sobre esta camada de proteção.
