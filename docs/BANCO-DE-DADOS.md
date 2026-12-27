# Banco de Dados — Novo Açaí Já

## 1. Estado Atual (Etapas 02 a 07 concluídas)

O banco foi modelado e implementado em PostgreSQL 17 + PostGIS, com Prisma ORM 6.19.3 e migrações SQL versionadas. As Etapas 03 a 07 adicionaram migrações de endurecimento da autenticação, autorização/auditoria, cadastro de lojas, cadastro/aprovação de entregadores e variantes de ingredientes do catálogo.

- **Local dos arquivos:** `apps/api/prisma/`
- **Schema Prisma:** `apps/api/prisma/schema.prisma` (78 tabelas de domínio, tipos enumerados e relações)
- **Migrações:** `apps/api/prisma/migrations/` (14 migrações versionadas, aplicadas em ordem)
- **Dados de referência:** `apps/api/prisma/seed.sql` (idempotente)
- **Testes SQL:** `apps/api/prisma/tests/schema_integrity_test.sql`
- **Variáveis de ambiente de exemplo:** `apps/api/.env.example` (sem credenciais reais)

Não existia banco de dados nem dados no repositório antes desta etapa (projeto greenfield). Portanto, não houve backup nem migração de dados existentes; todas as migrações atuais são exclusivamente de criação (`CREATE`), sem operações destrutivas.

### Como executar localmente

Requisitos: Node.js 22+, PostgreSQL 17 com extensão PostGIS disponível.

```bash
cd apps/api
npm install
# configure DATABASE_URL e JWT_ACCESS_SECRET em .env ou no ambiente (exemplo em .env.example)
npx prisma validate
npx prisma migrate deploy
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/tests/schema_integrity_test.sql
npm run test:auth   # requer DATABASE_URL apontando para banco de teste
npm run auth:bootstrap-admin  # requer BOOTSTRAP_ADMIN_EMAIL e BOOTSTRAP_ADMIN_PASSWORD
```

Observação: o script de teste SQL roda dentro de uma transação e faz `ROLLBACK` ao final; ele não deixa dados de teste no banco. O teste E2E `npm run test:auth` limpa as tabelas de usuários/autenticação antes de executar e deve ser usado somente em banco de teste, nunca em produção.

## 2. Decisões de Modelagem

- **Chaves primárias:** `UUID` (`gen_random_uuid()`, via `pgcrypto`).
- **Valores monetários:** todos os campos `*_cents` são `BIGINT` em centavos (inteiros). Não há `FLOAT`, `REAL`, `DOUBLE PRECISION` nem `NUMERIC` para dinheiro. Exemplo: R$ 50,00 = `5000`; R$ 500,00 = `50000`.
- **Datas:** `TIMESTAMPTZ` para eventos e `DATE`/`TIME` para horários e vencimentos. Fuso padrão da loja/pedido: `America/Sao_Paulo`, configurável.
- **Exclusão lógica:** `deleted_at` em usuários, lojas, clientes/endereços, produtos, categorias de produto, ingredientes, entregadores, documentos e cupons. Pedidos, pagamentos, auditoria e históricos não são excluídos.
- **Integridade referencial:** chaves estrangeiras com `ON DELETE RESTRICT/CASCADE/SET NULL` conforme o caso; nunca há exclusão em cascata de pedidos/pagamentos.
- **Isolamento por loja:** todas as tabelas privadas de loja possuem `store_id NOT NULL` e usam chaves estrangeiras compostas `(entidade_id, store_id)`, impedindo que um produto, item, entrega ou pagamento referencie entidade de outra loja. Consultas do backend devem sempre filtrar por `store_id` autorizado; a validação de autorização por papel será implementada nas etapas de autenticação e módulos de negócio.
- **PostGIS:** extensão `postgis` habilitada na primeira migração. Colunas geográficas usam `geography(Point,4326)` e `geography(MultiPolygon,4326)`, com índices GIST. O Prisma representa esses campos como `Unsupported("geography")`; a definição espacial exata está nas migrações SQL.
- **Restrições e índices:** `CHECK`, índices únicos parciais e índices GIST estão nas migrações SQL (o Prisma não os representa integralmente). O schema Prisma foi validado e o `prisma migrate diff` entre banco migrado e schema retornou "No difference detected".
- **Triggers:** a migração `20261222000800_triggers_and_integrity` cria:
  - `set_updated_at()` em todas as tabelas com `updated_at`;
  - imutabilidade (`prevent_mutation`) para `order_items`, `order_item_customizations`, `order_status_history`, `delivery_status_history`, `subscription_history`, `coupon_uses` e `audit_logs`;
  - imutabilidade de valores, snapshots e vínculos do pedido (`orders`), permitindo apenas evolução de status e campos de fluxo;
  - bloqueio de exclusão de pedidos;
  - `enforce_active_delivery_location()`: GPS do entregador só pode ser inserido/atualizado quando a entrega está em `accepted`, `picked_up` ou `in_transit`, pelo entregador responsável e com o `store_id` correto.
- **Snapshot do pedido:** `orders` guarda `store_snapshot`, `customer_snapshot`, `delivery_address_snapshot`, valores (subtotal, desconto, taxa, total) e modalidade; `order_items` guarda nome, tipo, tamanho, volume, preços unitários e totais; `order_item_customizations` guarda nomes de grupo/opção/ingrediente, quantidades, adicionais, alergênicos e detalhes. Alterações posteriores de preço no catálogo não alteram pedidos antigos.
- **Dados de cartão:** nenhuma tabela armazena número de cartão, CVV ou dados completos de cartão. Pagamentos guardam apenas método, valores e identificadores do provedor.
- **Documentos privados:** `courier_documents` guarda apenas `storage_key` privado e metadados; o arquivo não deve ir para diretório público.

## 3. Migrações Versionadas

| Ordem | Migração | Conteúdo |
|---|---|---|
| 001 | `20261222000100_extensions_and_enums` | Extensões `pgcrypto` e `postgis`, função `set_updated_at()` e todos os tipos enumerados |
| 002 | `20261222000200_identity_and_customers` | Usuários, papéis, permissões, sessões, tokens de senha, consentimentos, solicitações LGPD e dados de clientes |
| 003 | `20261222000300_stores_and_couriers` | Lojas, solicitações de cadastro, endereços, horários, configurações, funções/funcionários, contas financeiras, entregadores, documentos, veículos, recebimento e vínculos |
| 004 | `20261222000400_catalog_and_customizer` | Categorias, produtos, imagens, tamanhos, variações, ingredientes, personalizador e favoritos de produtos |
| 005 | `20261222000500_cart_orders_deliveries` | Zonas/taxas de entrega, campanhas, cupons, carrinhos, pedidos, itens, histórico, entregas, ofertas, atribuições e localizações |
| 006 | `20261222000600_payments_and_subscriptions` | Recebedores, pagamentos, reembolsos, eventos/webhooks, planos, assinaturas, pagamentos de assinatura e histórico |
| 007 | `20261222000700_complementary_and_audit` | Notificações, preferências, avaliações, auditoria e registros administrativos |
| 008 | `20261222000800_triggers_and_integrity` | Triggers de `updated_at`, imutabilidade de snapshots/históricos, proteção de pedidos e GPS em entrega ativa |
| 009 | `20261222000900_auth_hardening` | Alinhamento dos slugs dos papéis, `users.avatar_url`, `users.password_changed_at`, `email_change_tokens` e `login_attempts` |
| 010 | `20261222001000_authorization_audit_hardening` | Colunas `result` e `reason` em `audit_logs`, 17 novas permissões granulares (42 no total) e ajuste de permissões padrão de `store_employee` |
| 011 | `20261222001100_store_onboarding_and_approval` | Estado `under_review` em `store_status`, `whatsapp`/`responsible_name`/`correction_notes` em `stores`, `location` opcional em `store_addresses` e `action` em `store_approval_history` |
| 012 | `20261222001200_courier_onboarding_and_approval` | Estado `under_review` em `courier_status`, campos `whatsapp`, `birth_date`, `address`, `work_mode`, `correction_notes` e `motofrete_compliance` em `courier_profiles`, `cnh_number`/`cnh_category` opcionais no cadastro inicial, regra de disponibilidade apenas para aprovados e `action` em `courier_approval_history` |
| 013 | `20261223000100_ingredient_variants` | Tabela `ingredient_variants` por loja/ingrediente com chave minúscula, preço adicional em centavos, textura, disponibilidade, unicidade por ingrediente, FK composta de isolamento e trigger de `updated_at` |

## 4. Tabelas Implementadas (78)

### 4.1 Usuários, permissões e LGPD (11)
- `users`: cadastro, e-mail normalizado em minúsculas, hash de senha, avatar, status, verificação, data da última alteração de senha e exclusão lógica.
- `roles`: papéis globais (`super_admin`, `store_admin`, `store_employee`, `courier`, `customer`).
- `permissions`: permissões granulares por slug (25 no seed, incluindo `roles.manage`).
- `role_permissions`: relação papel × permissão.
- `user_roles`: relação usuário × papel.
- `user_sessions`: sessões com hash do refresh token, família, expiração e revogação.
- `password_reset_tokens`: tokens de recuperação com hash e expiração.
- `email_change_tokens`: tokens de verificação para alteração de e-mail, com novo endereço, hash, expiração e uso único.
- `login_attempts`: registro de tentativas de login por e-mail/IP, sucesso e data, usado no bloqueio contra força bruta.
- `consents`: consentimentos LGPD versionados, com concessão/revogação.
- `data_requests`: solicitações de acesso, correção, exclusão, portabilidade e anonimização.

### 4.2 Clientes (5)
- `customer_profiles`: dados complementares do cliente.
- `customer_preferences`: preferências de pagamento, idioma, notificações e restrições alimentares.
- `customer_addresses`: endereços com geolocalização PostGIS, padrão, favorito e exclusão lógica.
- `customer_favorite_stores`: lojas favoritas.
- `customer_favorite_products`: produtos favoritos com vínculo composto à loja.

### 4.3 Lojas, equipe e finanças (11)
- `stores`: cadastro, dados comerciais, documento, status (`pending`, `approved`, `suspended`, `rejected`), habilitação e aprovação.
- `store_registration_requests`: solicitações de cadastro de loja.
- `store_addresses`: endereços com coordenadas PostGIS.
- `store_settings`: entrega/retirada, taxas padrão, pedido mínimo, tempo de preparo, limite de pedidos e meios de pagamento aceitos.
- `store_opening_hours`: horários semanais por dia da semana (0 = domingo).
- `store_special_hours`: horários especiais por data.
- `store_roles`: funções personalizáveis por loja.
- `store_role_permissions`: permissões das funções da loja.
- `store_members`: funcionários vinculados à loja e à função.
- `store_approval_history`: histórico de aprovação/rejeição/suspensão.
- `store_financial_accounts`: contas de recebimento no provedor (sem dados de cartão).

### 4.4 Entregadores (7)
- `courier_profiles`: cadastro, CNH (número, categoria, validade), WhatsApp, data de nascimento, endereço manual (JSONB), modalidade (`platform`, `store_exclusive`, `both`), conformidade de motofrete (JSONB), status (`pending`, `under_review`, `approved`, `rejected`, `suspended`), disponibilidade (`is_online`, `is_available`), motivo de rejeição, notas de correção e aprovação.
- `courier_registration_requests`: solicitações de cadastro de entregador.
- `courier_documents`: documentos privados (CNH, foto de perfil), com `storage_key` privado, validade (`expires_at`), retenção (`retention_until`), verificação e exclusão lógica.
- `courier_vehicles`: veículos do entregador (tipo, marca, modelo, placa, ano).
- `courier_payout_info`: informações de recebimento mascaradas (Pix ou transferência bancária), sem dados de cartão.
- `courier_approval_history`: histórico imutável de decisões (submissão, análise, aprovação, rejeição, correções, suspensão, reativação), com estado anterior, novo estado, ação, motivo e responsável.
- `store_couriers`: vínculo entre entregadores e lojas (modalidade de entregador próprio).

### 4.5 Catálogo, ingredientes e personalizador (14)
- `ingredient_categories`: categorias globais de ingredientes (10 categorias de referência no seed).
- `product_categories`: categorias de produtos por loja.
- `ingredients`: ingredientes por loja, com alergênicos declarados pela ficha técnica da loja (`text[]`, sem inferência automática por marca).
- `ingredient_variants`: variantes por ingrediente e loja (chave minúscula, nome, acréscimo em centavos, textura, disponibilidade, atividade e ordem), com unicidade de chave/nome por ingrediente e FK composta de loja.
- `products`: produtos por loja, tipo (`acai_tradicional`, `vitamina`, `other`), regra de canudo e estilo de mistura.
- `product_images`: imagens públicas dos produtos.
- `product_sizes`: tamanhos e volumes em ml, preço em centavos e padrão por produto.
- `product_variants`: variações e ajuste de preço em centavos.
- `product_ingredients`: ingredientes disponíveis por produto, padrão, disponibilidade e acréscimo.
- `customization_steps`: etapas do personalizador por loja.
- `customization_groups`: grupos de personalização com regras de seleção (única/múltipla, mínimo, máximo, obrigatório, quantidade).
- `customization_options`: opções dos grupos, vínculo opcional com ingrediente, adicional em centavos e porção em ml.
- `product_customization_groups`: grupos aplicáveis a cada produto.
- `product_size_customization_limits`: limites de seleção específicos por tamanho.

### 4.6 Carrinho, pedidos e cupons (10)
- `campaigns`: campanhas por loja ou da plataforma (`store_id` nulo).
- `coupons`: cupons por loja (valor fixo ou percentual em base 10000), limites, validade e exclusão lógica.
- `carts`: carrinho por cliente e loja, com modalidade, endereço e cupom.
- `cart_items`: itens do carrinho com produto, tamanho, variação, quantidade e preço.
- `cart_item_customizations`: personalizações do carrinho.
- `orders`: pedido com valores em centavos, modalidade, snapshots imutáveis, código único e chave de idempotência.
- `order_items`: itens congelados do pedido (nome, tipo, tamanho, volume, preços, quantidade e total).
- `order_item_customizations`: personalizações congeladas (nomes, quantidades, adicionais e alergênicos).
- `order_status_history`: histórico imutável de estados do pedido.
- `coupon_uses`: utilizações de cupom, imutáveis, uma por pedido.

### 4.7 Entregas e geolocalização (7)
- `delivery_zones`: áreas de entrega por loja em `geography(MultiPolygon,4326)` com índice GIST.
- `delivery_fees`: regras de taxa por zona/faixa de distância e pedido mínimo.
- `deliveries`: entrega vinculada ao pedido, com coordenadas, distância, duração, taxa e valores do entregador.
- `delivery_assignments`: atribuições de entrega ao entregador.
- `delivery_offers`: ofertas enviadas ao entregador (histórico de ofertas).
- `delivery_status_history`: histórico imutável de estados da entrega.
- `courier_locations`: histórico de localização GPS, com expiração padrão de 30 dias e trigger que restringe a entrega ativa.

### 4.8 Pagamentos e assinaturas (8)
- `payment_recipients`: recebedores no provedor (loja, entregador ou plataforma).
- `payments`: pagamentos de pedidos, valores separados por destino, status e idempotência.
- `refunds`: reembolsos vinculados ao pagamento.
- `subscription_plans`: planos das lojas; seed com `mensal` (5000 centavos) e `anual` (50000 centavos), ambos com 30 dias de teste.
- `subscriptions`: assinaturas das lojas (uma vigente por loja).
- `subscription_payments`: cobranças de assinatura.
- `payment_events`: eventos/webhooks idempotentes por provedor e ID do evento.
- `subscription_history`: histórico imutável de alterações de assinatura.

### 4.9 Recursos complementares e auditoria (5)
- `notifications`: notificações por canal, status e vínculo opcional com usuário/loja/pedido.
- `notification_preferences`: preferências por usuário, canal e tipo de evento.
- `reviews`: avaliações vinculadas a pedido concluído (1 a 5), com resposta da loja.
- `audit_logs`: trilha de auditoria imutável.
- `admin_records`: registros de decisões administrativas.

## 5. Relacionamentos e Regras Relevantes no Banco

- **Regra do açaí e da vitamina:** `CHECK` em `products` impede `acai_tradicional` com canudo e exige que `vitamina` use canudo e mistura homogênea.
- **Variantes de ingredientes:** `CHECK` impede preço adicional negativo, `variant_key` em minúsculas e unicidade de chave/nome por ingrediente, com FK composta impedindo vínculo entre lojas.
- **Pedido consistente:** `CHECK` garante `total_cents = subtotal_cents - discount_cents + delivery_fee_cents`, desconto menor ou igual ao subtotal e endereço obrigatório para entrega.
- **Itens consistentes:** `CHECK` garante `unit_total_cents = unit_base_price_cents + customizations_unit_total_cents` e `line_total_cents = unit_total_cents * quantity`.
- **Um padrão por contexto:** índices únicos parciais garantem um endereço padrão por cliente, um endereço principal por loja, um tamanho padrão por produto, uma imagem principal por produto, um veículo ativo por entregador, uma conta financeira padrão por loja e uma assinatura vigente por loja.
- **Disponibilidade de entregador:** `courier_profiles_online_requires_approved_check` impede `is_online`/`is_available` verdadeiros fora do estado `approved`; `work_mode` só aceita `platform`, `store_exclusive` ou `both`.
- **Um carrinho ativo por cliente/loja:** índice único parcial em `carts`.
- **Ofertas de entrega:** `delivery_offers` possui índice único parcial para uma única oferta `pending` por entrega/entregador, e `delivery_assignments` possui índice único parcial de vínculo ativo por entrega; `courier_approval_history` e `delivery_status_history` são imutáveis por trigger.
- **Idempotência:** chaves únicas parciais em `orders(customer_id, idempotency_key)`, `payments(customer_id, idempotency_key)`, `payments(provider, provider_payment_id)` e `payment_events(provider, provider_event_id)`.
- **Vínculos entre lojas:** FKs compostas em catálogo, carrinho, pedidos, entregas, cupons, pagamentos e assinaturas impedem referências cruzadas entre lojas no nível do banco.
- **Snapshots:** triggers impedem alteração de valores/snapshots de pedidos e de itens/personalizações já gravados.

## 6. Seed de Referência

`apps/api/prisma/seed.sql` cria/atualiza de forma idempotente:

- 5 papéis globais: `super_admin`, `store_admin`, `store_employee`, `courier`, `customer`.
- 42 permissões e seus vínculos (80 vínculos; o papel `super_admin` recebe todas; `courier` possui `couriers.manage_own`, `courier_deliveries.manage_own`, `courier_documents.read_own` e `orders.read_own`).
- 10 categorias de ingredientes alinhadas ao pacote de texturas (`acai`, `frutas`, `cremes`, `coberturas`, `complementos`, `barras`, `bombons`, `wafer`, `oreo_biscoitos`, `outros`).
- 2 planos de assinatura: `mensal` (R$ 50,00 = 5000 centavos) e `anual` (R$ 500,00 = 50000 centavos), ambos com 30 dias de teste.

O seed não cria usuários, lojas, produtos nem credenciais. O primeiro `SUPER_ADMIN` deve ser criado pelo script `npm run auth:bootstrap-admin` com variáveis de ambiente (`BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, `BOOTSTRAP_ADMIN_NAME`).

## 7. Testes Executados (Etapas 02 a 07)

Ambiente de validação: PostgreSQL 17.10 com PostGIS 3.7.0, Node.js 22.24.0 e Prisma 6.19.3.

- `npx prisma validate`: schema válido.
- `npx prisma migrate deploy` em banco vazio: 14 migrações aplicadas com sucesso (incluindo `20261223000100_ingredient_variants`).
- Segunda execução de `npx prisma migrate deploy`: nenhuma migração pendente.
- `npx prisma migrate status`: banco atualizado.
- `npx prisma generate`: Prisma Client gerado com sucesso.
- `npx prisma migrate diff --from-url ... --to-schema-datamodel prisma/schema.prisma --exit-code`: "No difference detected".
- Seed executado sem duplicação: 5 papéis, 42 permissões, 80 vínculos papel-permissão, 10 categorias e 2 planos.
- `schema_integrity_test.sql`: todos os testes passaram (transação revertida ao final), cobrindo:
  - 78 tabelas de domínio, PostGIS habilitado e todas as 35 colunas `*_cents` como `BIGINT`;
  - dados do seed e preços dos planos;
  - e-mail minúsculo, preço negativo, regra de canudo do açaí e da vitamina;
  - bloqueio de referências entre lojas em produto/categoria, produto/ingrediente, item/pedido e variantes de ingredientes;
  - preço adicional negativo, chave minúscula e unicidade de variantes de ingredientes;
  - consistência de totais de pedido, desconto, endereço de entrega, item, cupom e avaliação;
  - unicidade de endereço padrão, carrinho ativo, assinatura vigente e evento de pagamento;
  - preservação do snapshot do pedido após alteração do preço do produto e bloqueio de alteração/exclusão de pedidos, itens, personalizações, históricos, cupons usados e auditoria;
  - GPS permitido somente em entrega ativa com entregador responsável e bloqueado após finalização, antes do aceite e com loja errada;
  - consulta espacial PostGIS (`ST_Covers`) e trigger de `updated_at`.
- `npm run test:auth` (Jest + Supertest contra PostgreSQL real): 24/24 cenários E2E aprovados, cobrindo cadastro, login, sessões, rotação/reutilização de refresh token, logout, expiração, bloqueio por tentativas, recuperação de senha, atualização de perfil, alteração de senha/e-mail, encerramento de conta, autorização, múltiplos perfis e proteção do último `SUPER_ADMIN` ativo.
- `npm test` (Etapas 03 a 07): **63/63 testes E2E aprovados** em 5 suítes (`auth`, `security`, `stores`, `couriers`, `catalog`), incluindo 12 cenários de catálogo/ingredientes/personalização contra PostgreSQL real.

## 8. Pendências e Limitações Conhecidas

- RLS (Row Level Security) não foi habilitado; o isolamento por loja depende de `store_id` obrigatório, FKs compostas e filtros no backend já implementados nos módulos de catálogo, lojas, entregadores e painéis.
- O schema Prisma não representa `CHECK`, índices parciais, triggers e o tipo exato de `geography`; essas regras vivem nas migrações SQL e devem ser preservadas em alterações futuras.
- Os módulos de negócio das etapas seguintes (montador visual, pedidos, pagamentos, entregas, notificações externas, frontend etc.) ainda não foram implementados; as Etapas 03 a 07 entregaram autenticação/usuários, autorização/auditoria, lojas, entregadores e catálogo/ingredientes.
- Limpeza automática de `login_attempts`, sessões expiradas, `courier_locations` expiradas e de documentos de entregadores conforme `retention_until`/`expires_at` depende de job/rotina a implementar nas próximas etapas.
- Nenhuma migração foi executada em banco de produção; o proprietário deverá fornecer a `DATABASE_URL` do ambiente real.


## Etapa 08
- Migra??o `20261223000200_store_team_and_courier_links`: adiciona valor `invited` ao enum `store_courier_status` (total 14 migra??es; 78 tabelas).
