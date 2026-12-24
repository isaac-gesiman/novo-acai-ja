# Etapa 07 - Catálogo e Ingredientes

## Objetivo
Implementar no backend e no banco o catálogo configurável por loja: categorias de produtos, produtos, tamanhos e preços em centavos, variações de produto, ingredientes com alergênicos declarados pela loja, variantes de ingredientes, etapas/grupos/opções de personalização, vínculos de grupos e ingredientes ao produto e limites de seleção por tamanho. Também foi entregue a importação idempotente do catálogo de referência gerado a partir do pacote de texturas e o catálogo público somente para lojas aprovadas e habilitadas.

Esta etapa não implementa o montador visual nem a interface do frontend (Prompt 07 / Etapa 11).

## Modelo e Migração
- Migração `20261223000100_ingredient_variants` (13ª migração versionada; total de **78 tabelas**).
- Nova tabela `ingredient_variants`: `store_id`, `ingredient_id`, `variant_key` normalizado em minúsculas, `name`, `price_delta_cents >= 0`, `texture_file`, `is_available`, `is_active` e `sort_order`.
- Unicidade de chave e de nome por ingrediente, FK composta `(ingredient_id, store_id)` para isolamento entre lojas e trigger `set_updated_at`.
- O schema Prisma possui `ingredient_variants` com relações em `ingredients` e `stores`.
- O produto passou a aceitar `requiresCustomizer`, `isActive`, `isAvailable` e `sortOrder` no painel da loja; alterar `productKind` recalcula automaticamente `strawPolicy` e `mixStyle` no servidor.

## Regras de Negócio
- Cada loja define seus próprios preços, disponibilidade, ingredientes, produtos, tamanhos, grupos e opções; valores são sempre `BIGINT` em centavos.
- Açaí tradicional nunca usa canudo (`straw_policy = never`, mistura em camadas); vitamina sempre usa canudo (`required`) e mistura homogênea (`homogeneous`).
- Ingredientes da loja guardam `allergens` declarados pela ficha técnica, normalizados (sem duplicatas), sem inferência automática por marca.
- Importação do catálogo de referência cria itens ausentes como inativos e indisponíveis, com preço zero e `allergens = []`; aceita lista opcional de `slugs` (rejeita desconhecidos), é idempotente e nunca sobrescreve itens já configurados pela loja.
- O catálogo de referência é gerado por `apps/api/scripts/generate-catalog-reference.js` a partir de `assets/texturas_novo_acai_ja_atualizadas/manifesto.json` e `variantes.json`: **143 ingredientes**, **213 variantes**, **10 categorias**, **4 modelos de produto** e **9 tamanhos sugeridos**.
- Nomes de marcas no catálogo são apenas referências comerciais/menu, sem afirmação de parceria; não há fotos de marcas sem autorização.
- Regras de personalização validadas no servidor:
  - grupo `single` exige exatamente `maxSelections === 1`;
  - grupo obrigatório exige `minSelections >= 1`;
  - `minSelections <= maxSelections`;
  - sem quantidade por opção (`allowQuantity = false`), `maxQuantityPerOption = 1`;
  - opção respeita `max_quantity_per_option` do grupo;
  - limite por tamanho exige grupo vinculado ao produto, respeita `minSelections <= maxSelections`, seleção única com máximo 1 e máximo não superior ao máximo do grupo;
  - categoria de ingrediente precisa estar ativa;
  - recursos de outra loja ou inexistentes retornam `404` (com auditoria de tentativa cruzada quando aplicável).
- Exclusões protegidas: categoria com produtos, etapa com grupos, grupo vinculado a produto e tamanho em uso retornam `409`.

## Endpoints Públicos
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/catalog/reference` | Catálogo de referência (143 ingredientes, 213 variantes, 10 categorias, 4 modelos, 9 tamanhos); sem disponibilidade ou alergênicos inferidos |
| GET | `/api/catalog/ingredient-categories` | Categorias globais de ingredientes |
| GET | `/api/stores/public/:slug/catalog` | Catálogo público somente de loja `approved`, habilitada e não excluída, com itens ativos e disponíveis e limites vigentes |

O catálogo público não expõe dados internos da loja ( proprietário, documento, campos administrativos) e não lista produtos inativos, indisponíveis, de categoria inativa, tamanhos inativos, ingredientes/opções/variantes indisponíveis nem grupos desvinculados.

## Endpoints Administrativos por Loja
Base: `/api/stores/:storeId/catalog` (leitura com `store_catalog.view`; mutações com permissões específicas de gerenciamento de catálogo/produtos).

| Método | Rota | Descrição |
|---|---|---|
| GET/POST | `/categories` | Lista e cria categorias de produto |
| GET/PATCH/DELETE | `/categories/:categoryId` | Consulta, atualiza e exclui categoria |
| GET/POST | `/ingredients` | Lista e cria ingredientes com alergênicos |
| GET/PATCH/DELETE | `/ingredients/:ingredientId` | Consulta, atualiza e exclui logicamente ingrediente |
| POST | `/ingredients/import-reference` | Importa catálogo de referência de forma idempotente |
| PATCH | `/ingredients/:ingredientId/availability` | Altera disponibilidade do ingrediente |
| POST | `/ingredients/:ingredientId/variants` | Cria variante do ingrediente |
| PATCH/DELETE | `/ingredients/:ingredientId/variants/:variantId` | Atualiza e exclui variante do ingrediente |
| GET/POST | `/customization-steps` | Lista e cria etapas de personalização |
| PATCH/DELETE | `/customization-steps/:stepId` | Atualiza e exclui etapa |
| GET/POST | `/customization-groups` | Lista e cria grupos de personalização |
| PATCH/DELETE | `/customization-groups/:groupId` | Atualiza e exclui grupo |
| GET/POST | `/customization-groups/:groupId/options` | Lista e cria opções do grupo |
| PATCH/DELETE | `/customization-groups/:groupId/options/:optionId` | Atualiza e exclui opção |

## Endpoints Administrativos por Produto
Base: `/api/stores/:storeId/products/:productId`.

| Método | Rota | Descrição |
|---|---|---|
| GET/POST | `/sizes` | Lista e cria tamanhos com preço em centavos e padrão único |
| PATCH/DELETE | `/sizes/:sizeId` | Atualiza e exclui tamanho |
| PATCH | `/sizes/:sizeId/availability` | Altera disponibilidade do tamanho |
| GET/POST | `/variants` | Lista e cria variações do produto com acréscimo em centavos |
| PATCH/DELETE | `/variants/:variantId` | Atualiza e exclui variação do produto |
| GET/POST | `/ingredients` | Lista e vincula ingredientes ao produto (acréscimo, quantidade máxima, padrão e disponibilidade) |
| PATCH/DELETE | `/ingredients/:linkId` | Atualiza e remove vínculo produto-ingrediente |
| GET/POST | `/customization-groups` | Lista e vincula grupos de personalização ao produto |
| PATCH/DELETE | `/customization-groups/:attachmentId` | Atualiza e desvincula grupo do produto |
| GET | `/customization-limits` | Lista limites por tamanho |
| PUT | `/sizes/:sizeId/customization-limits/:groupId` | Cria ou atualiza limite do grupo naquele tamanho |
| DELETE | `/sizes/:sizeId/customization-limits/:groupId` | Remove limite do grupo no tamanho |

## Auditoria e Isolamento
- Mutações registram `audit_logs` com entidade, antes/depois quando aplicável, ator e resultado (`store.*` para catálogo/produto, `store.ingredients_reference_imported` para importação).
- Acesso cruzado entre lojas em recursos do catálogo gera `security.cross_store_access_denied` com `resource_store_id`/motivo; ausência de permissão gera `security.store_access_denied` com `requiredPermission` ou motivo de perfil.
- Funcionário com `store_catalog.view` consulta o catálogo, mas não cria/altera/exclui nem importa referências.
- Cliente não acessa rotas administrativas de catálogo.

## Testes Executados
- `prisma migrate status`: 13 migrações aplicadas, banco atualizado.
- `prisma migrate diff`: sem diferenças entre banco migrado e `schema.prisma`.
- `seed.sql`: 5 papéis, 42 permissões, 80 vínculos e 10 categorias de ingredientes.
- `schema_integrity_test.sql`: 78 tabelas e novos testes de `ingredient_variants` (preço negativo, chave minúscula, FK entre lojas e unicidade por ingrediente) aprovados.
- `npm run typecheck` e `npm run build`: aprovados.
- `npm test` (5 suítes, **63/63 testes E2E aprovados**), incluindo **12 cenários** em `test/catalog.e2e-spec.ts`:
  1. referência pública com contagens, categorias, modelo de açaí/vitaminas e ausência de alergênicos/preços inferidos;
  2. importação parcial/total/idempotente sem sobrescrita, permissões e auditoria;
  3. ingredientes da loja com alergênicos normalizados, disponibilidade, exclusão lógica e auditoria;
  4. variantes de ingredientes com chave minúscula, preço adicional, textura, disponibilidade e unicidade;
  5. categorias e produtos com regras de tipo/canudo/mistura, isolamento e disponibilidade;
  6. tamanhos com preços em centavos, padrão único, disponibilidade e bloqueio de duplicidade;
  7. variações de produto com preço adicional e exclusão auditada;
  8. vínculos produto-ingrediente, variantes, quantidade máxima e isolamento entre lojas;
  9. etapas, grupos e opções com todas as regras de seleção/quantidade e proteção de exclusão;
  10. vínculos de grupos ao produto, limites por tamanho e bloqueios de exclusão em uso;
  11. catálogo público apenas de loja aprovada/habilitada, filtrando itens inativos/indisponíveis e expondo limites vigentes;
  12. funcionário somente leitura, negações auditadas e cobertura completa das ações de auditoria.

## Pendências
- Montador visual do personalizador e interface web/mobile (Prompt 07 / Etapa 11).
- Fotos reais de produtos/marcas dependem de autorização de uso e revisão de direitos; o pacote atual é prototípico.
- Validação externa de valores/nomes comerciais e políticas de alergênicos pela loja permanece sob responsabilidade do proprietário.
