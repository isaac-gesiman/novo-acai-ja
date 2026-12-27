# Arquitetura — Novo Açaí Já

## 1. Tecnologias Escolhidas e Justificativas

Como o repositório iniciou sem código de aplicação, adotou-se a stack de referência completa, evitando retrabalho e garantindo compatibilidade entre web, API, banco espacial e aplicativo Android:

- **Backend:** Node.js + TypeScript + **NestJS** (arquitetura modular nativa, injeção de dependência, guards de autorização, validação com `class-validator`, fácil integração com Swagger/OpenAPI e WebSockets).
- **Banco de Dados:** **PostgreSQL** com **PostGIS** (integridade referencial, transações ACID, valores em centavos e consultas espaciais para áreas de entrega) + **Prisma ORM** (migrações versionadas e tipagem segura).
- **Filas e Cache:** **Redis** + **BullMQ** (processamento assíncrono de webhooks, notificações, conciliação e expiração de sessões/carrinhos).
- **Tempo Real:** **WebSockets** (atualização de status de pedidos e rastreamento de entregador durante entrega ativa).
- **Frontend Web:** **React + TypeScript + Vite + Tailwind CSS**, com **React Router** (rotas por perfil), **TanStack Query** (cache e sincronização com a API) e **Leaflet** (OpenStreetMap).
- **Aplicativo Android:** **Capacitor + React**, compartilhando a mesma base de código/regras de negócio do frontend e consumindo exclusivamente a API central, sem banco local paralelo.

## 2. Estrutura de Pastas Prevista (Monorepo)

```text
novo-acai-ja/
├── AGENTS.md
├── assets/                          # Logo oficial e texturas prototípicas
├── docs/                            # Documentação permanente e por etapa
├── apps/
│   ├── api/                         # Backend NestJS + Prisma + PostGIS
│   │   ├── prisma/                  # Schema e migrações
│   │   └── src/
│   │       ├── common/              # Guards, decorators, filtros, pipes, logger
│   │       └── modules/             # Módulos de domínio isolados
│   └── web/                         # Frontend React + Vite + Tailwind + Capacitor
│       ├── android/                 # Projeto nativo Capacitor (Etapa 12)
│       └── src/
│           ├── features/            # Módulos de UI por perfil e domínio
│           └── shared/              # Componentes, hooks, cliente HTTP, tema roxo
└── packages/
    └── shared/                      # Tipos, enums e constantes compartilhadas (opcional)
```

## 3. Separação dos Módulos (Backend)

Cada módulo possui responsabilidade única, controllers, services, DTOs e testes próprios:

- **auth:** Cadastro, login, recuperação de senha, sessões/JWT, consentimento LGPD. **Implementado na Etapa 03** (`apps/api/src/modules/auth/`).
- **users:** Dados de usuários, perfis, alteração de senha/e-mail, encerramento de conta e administração de usuários. **Implementado na Etapa 03** (`apps/api/src/modules/users/`).
- **rbac:** Perfis canônicos (`SUPER_ADMIN`, `STORE_ADMIN`, `STORE_EMPLOYEE`, `COURIER`, `CUSTOMER`, slugs `super_admin`, `store_admin`, `store_employee`, `courier`, `customer`) e guards de autorização no servidor. **Base implementada na Etapa 03** com `JwtAuthGuard`, `PermissionsGuard`, `@Public()`, `@CurrentUser()` e `@RequirePermissions(...)`; permissões carregadas do banco a cada requisição.
- **stores:** Cadastro de lojas, aprovação administrativa, horários, taxa e área de entrega. **Implementado na Etapa 05** (`apps/api/src/modules/stores/`, incluindo `AdminStoresController`).
- **store-members:** Funcionários vinculados à loja e suas permissões.
- **couriers:** Cadastro de entregadores (CNH + foto de perfil), aprovação, disponibilidade. **Implementado na Etapa 06** (`apps/api/src/modules/couriers/`, incluindo `AdminCouriersController`).
- **catalog / products / ingredients:** Produtos, tamanhos (incluindo familiares), grupos de adicionais, ingredientes, preços por loja e alergênicos. **Backend implementado na Etapa 07** (`apps/api/src/modules/catalog/`): categorias, produtos, tamanhos, variações, ingredientes e variantes, etapas/grupos/opções, vínculos produto-ingrediente/grupo, limites por tamanho e catálogo público/referência. Detalhes em `docs/etapas/07-catalogo-e-ingredientes.md`.
- **customizer:** Regras de montagem visual (açaí sem canudo, vitamina com canudo, preenchimento progressivo). **Regras de negócio do catálogo entregues na Etapa 07**; montador visual e interface ficam para o Prompt 07 / Etapa 11.
- **cart:** Carrinho isolado por loja.
- **orders:** Criação, validação de preços no servidor, snapshot de itens, máquina de estados e histórico.
- **payments:** Pagamentos de pedidos, validação de webhooks, idempotência e conciliação.
- **subscriptions:** Assinaturas das lojas (R$ 50/mês ou R$ 500/ano, 30 dias grátis após aprovação).
- **deliveries:** Atribuição, aceite/recusa e ciclo de entrega.
- **geolocation:** Geocodificação (Nominatim), rotas (OSRM), validação espacial (PostGIS) e GPS ativo somente durante entrega.
- **notifications:** Eventos de status e preferências. **Registro em banco implementado nas Etapas 05 e 06** (`NotificationsService`, notificações in-app); disparo externo (e-mail/push/WebSocket) pendente.
- **reviews & coupons:** Avaliações vinculadas a pedidos concluídos e cupons configuráveis por loja.
- **admin, reports & audit:** Painel administrativo, relatórios (separando receita de assinaturas do volume de vendas das lojas) e trilha de auditoria.

## 4. Fluxos de Comunicação

- **Frontend → API:** Chamadas HTTPS REST (JSON) via cliente tipado + TanStack Query, com token de sessão/Bearer.
- **Backend → Banco:** Prisma ORM com transações ACID para operações críticas (pedidos, pagamentos, assinaturas) e queries PostGIS para áreas de entrega.
- **Pagamentos e Webhooks:** Provedor envia webhook → endpoint dedicado valida assinatura → enfileira no BullMQ para processamento idempotente → atualiza pedido/assinatura.
- **Notificações e Rastreamento:** Eventos de pedido e coordenadas GPS (apenas em entrega ativa) são publicados via WebSockets para cliente e loja autorizados.
- **Android (Capacitor):** Consome a mesma API REST/WebSocket e acessa recursos nativos (GPS em entrega ativa, câmera/arquivos) via plugins Capacitor com permissões mínimas.

## 5. Estratégia de Segurança, Armazenamento e Testes

- **Segurança:** Validação estrita no servidor (`ValidationPipe` com `whitelist` e `forbidNonWhitelisted`), isolamento por `store_id`, senhas com Argon2id, JWT de acesso curto + refresh token opaco rotativo com hash SHA-256, detecção de reutilização, proteção contra força bruta (`@nestjs/throttler` + `login_attempts`), respostas genéricas em login/recuperação, sem segredos no código, proteção contra IDOR, `helmet`, CORS restrito e auditoria de ações sensíveis em `audit_logs` (implementado na Etapa 03).
- **Autenticação e autorização (Etapa 03):** rotas sob `/api`, health público, guard global de sessão consultando o banco, permissões granulares por papel, proteção do último `SUPER_ADMIN` ativo, bootstrap administrativo somente por variáveis de ambiente e testes E2E com PostgreSQL real (`apps/api/test/auth.e2e-spec.ts`). Detalhes em `docs/etapas/03-autenticacao.md`.
- **Isolamento, auditoria e armazenamento privado (Etapa 04):** `StoreAccessGuard`, `PrivateStorageService`, auditoria imutável com resultado/motivo e download autenticado de documentos privados. Detalhes em `docs/etapas/04-autorizacao-e-auditoria.md`.
- **Cadastro e aprovação de lojas e entregadores (Etapas 05 e 06):** validações e transições de estado no servidor, aprovação administrativa com histórico imutável, disponibilidade de entregador separada da aprovação, restrição por loja para entregador exclusivo e documentos privados (CNH e foto de perfil) com retenção definida e sem URL pública. Detalhes em `docs/etapas/05-cadastro-e-gestao-de-lojas.md` e `docs/etapas/06-cadastro-aprovacao-entregadores.md`.
- **Catálogo e ingredientes (Etapa 07):** persistência relacional por loja com preços em centavos, variantes de ingredientes, grupos/opções/limites por tamanho, importação idempotente do catálogo de referência, catálogo público filtrado por loja aprovada/habilitada e itens ativos/disponíveis, isolamento com `404`/auditoria e trilha completa em `audit_logs`. Detalhes em `docs/etapas/07-catalogo-e-ingredientes.md`.
- **Armazenamento:**
  - *Público:* Logos, imagens de lojas/produtos e texturas.
  - *Privado:* CNH, documentos de entregadores/lojas e comprovantes administrativos (nunca em diretórios públicos; acesso via URL assinada ou endpoint autenticado com verificação de papel).
- **Testes:** Unitários (regras de negócio, preços em centavos, máquina de estados), integração (API + PostgreSQL/PostGIS + isolamento entre lojas) e E2E (fluxos críticos).
- **Credenciais e DevTools (F12):** a API envia `Cache-Control: no-store`, `Pragma: no-cache`, `X-Content-Type-Options: nosniff` e oculta `X-Powered-By`; respostas de autenticação nunca incluem senha/hash. O frontend (Etapa 11), ao ser criado, deve seguir: campo de senha com `type="password"` e `autocomplete="current-password"` sem valor pré-preenchido; nenhuma credencial de teste ou produção no HTML/JS; nenhum `console.log` de login/senha/token; access token apenas em memória e renovação via refresh token em cookie `HttpOnly`, `Secure` e `SameSite` (ou estratégia equivalente aprovada), nunca em `localStorage` ou query string; logout deve limpar estado e chamar o endpoint de logout.

## 6. Integrações Necessárias e Pendências

- **E-mail transacional:** estrutura SMTP implementada na Etapa 03; pendente obter credenciais SMTP reais do proprietário (em desenvolvimento/teste os e-mails vão para caixa de saída JSON local).
- **Pagamentos:** Definir provedor (ex.: Mercado Pago) e obter credenciais de sandbox/produção.
- **Mapas/Rotas:** Configurar instâncias/políticas de uso de Nominatim e OSRM para produção.
- **Push (Android):** Configurar credenciais (ex.: FCM) na Etapa 13.


## Atualiza??o Etapa 08
- Store panel passou a gerenciar convites/aceite/permiss?es individuais de funcion?rios e convites/aceite/status de entregadores vinculados por loja, com auditoria e isolamento no servidor.
