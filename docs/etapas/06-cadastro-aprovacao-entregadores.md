# Etapa 06 - Cadastro, Documentação e Aprovação de Entregadores

## Objetivo
Implementar, no backend e no banco, o cadastro de entregadores, o envio privado de documentos, as modalidades de atuação, o fluxo de análise e decisão administrativa (aprovação, rejeição, solicitação de correções, suspensão e reativação), a disponibilidade online/offline e o painel do entregador (perfil, ofertas, entrega atual, etapas, ganhos, histórico, avaliações, documentos e dados de recebimento). Não inclui o sistema completo de distribuição de entregas das etapas seguintes.

## Estados do Cadastro (`courier_status`)
- **`pending` (`PENDING`):** cadastro recebido, aguardando início da análise administrativa. Não pode ficar online e não recebe ofertas.
- **`under_review` (`UNDER_REVIEW`):** cadastro em análise ou com correções solicitadas pendentes de reenvio. Não pode ficar online e não recebe ofertas.
- **`approved` (`APPROVED`):** entregador aprovado. A disponibilidade (`is_online` / `is_available`) é um estado operacional separado e só pode ser ativada após a aprovação.
- **`rejected` (`REJECTED`):** cadastro rejeitado com motivo obrigatório e eventuais orientações de correção. Pode ser corrigido e reenviado.
- **`suspended` (`SUSPENDED`):** entregador suspenso administrativamente. A suspensão derruba `is_online` e `is_available`, bloqueia novas ofertas e impede respostas a ofertas existentes.

Toda decisão administrativa registra responsável, data, estado anterior, novo estado, ação e motivo em `courier_approval_history` (tabela imutável por trigger), além de `admin_records` e `audit_logs`.

## Modalidades de Atuação (`work_mode`)
- **`platform`:** entregador da plataforma. Não informa lojas no cadastro inicial; não é restrito por vínculos.
- **`store_exclusive`:** entregador próprio de loja. Exige ao menos uma loja aprovada e habilitada no cadastro; as consultas de ofertas, entregas, entrega atual, ganhos e histórico são filtradas pelos vínculos ativos em `store_couriers`.
- **`both`:** atua na plataforma e em lojas autorizadas, quando houver vínculo ativo.

O vínculo entregador-loja é armazenado em `store_couriers` e pode ser criado/removido por administrador (`POST/DELETE /api/admin/couriers/:courierId/stores`). Entregador com vínculo ativo ou modalidade `store_exclusive` não acessa ofertas, entregas ou histórico de loja não vinculada (retorno `404` com auditoria `security.courier_offer_access_denied` / `security.courier_delivery_access_denied`).

## Regras de Cadastro
- Dados obrigatórios: nome completo, e-mail, telefone, data de nascimento, número da CNH, categoria da CNH, validade da CNH, modalidade de veículo, dados de recebimento (Pix ou transferência bancária), senha (no cadastro público) ou vínculo com conta existente (`POST /api/couriers/register-authenticated`), aceite dos termos e da política de privacidade com consentimentos LGPD versionados.
- Dados opcionais: WhatsApp, CPF (validado quando informado), foto/endereço (endereço manual sem GPS obrigatório) e dados de motofrete.
- Idade mínima: 18 anos completos; para motocicleta (motofrete), 21 anos completos.
- CNH: obrigatória e dentro da validade; categoria A ou AB para motocicleta; categoria B ou AB para carro; placa obrigatória para motocicleta.
- O CPF é único entre entregadores ativos, o e-mail não pode duplicar usuários existentes no cadastro público e o usuário recebe o papel `courier`.
- Alterações cadastrais sensíveis em entregador já aprovado (CNH, categoria, validade, veículo, modalidade, motofrete) devolvem a solicitação para `pending` e exigem nova análise.
- Dados de recebimento são armazenados mascarados em `courier_payout_info` (chave Pix, documento do titular, agência e conta não são expostos em texto puro nas respostas).

## Requisitos Legais de Motofrete
Com base na Lei 12.009/2009 e na Resolução CONTRAN 1.020/2025, o cadastro coleta declarações em `courier_profiles.motofrete_compliance` (JSONB) e a aprovação exige:
- CNH categoria A ou AB;
- pelo menos 2 anos de habilitação na categoria A (`cnhCategorySince`);
- observação EAR (`hasEarObservation`);
- curso especializado de motofretista (`hasSpecializedCourse`);
- autorização municipal para atividade remunerada (`municipalPermitConfirmed`);
- placa da motocicleta informada.

Pendências são calculadas no servidor (`GET /api/couriers/me/approval` e detalhe administrativo): `vehicle_missing`, `vehicle_plate_missing`, `cnh_document_missing`, `profile_photo_missing`, `cnh_validity_missing`, `cnh_expired`, `cnh_category_a_missing`, `motofrete_ear_missing`, `motofrete_course_missing`, `motofrete_municipal_permit_missing`, `motofrete_category_since_missing`, `motofrete_category_a_two_years_missing`, `motofrete_category_since_invalid`. A aprovação é bloqueada enquanto houver pendências.

Importante: o envio da imagem da CNH não comprova habilitação nem autorização municipal. A conferência documental humana é obrigatória e a validação oficial junto aos órgãos competentes permanece como pendência externa (ver `docs/INTEGRACOES.md`).

## Documentos e Privacidade
- No cadastro inicial são aceitos e exigidos apenas **CNH** e **foto de perfil** (`cnh` e `profile_photo`). Tipos como `cpf` e `crlv` são rejeitados no cadastro inicial, conforme regra obrigatória do projeto.
- Formatos aceitos: PDF, JPEG e PNG (foto de perfil apenas JPEG/PNG), com limite de 5 MB, validação de base64 e de assinatura binária (magic bytes).
- Os arquivos são gravados por `PrivateStorageService` em diretório privado (`PRIVATE_STORAGE_DIR`), fora de qualquer diretório estático. O `storage_key` nunca é exposto em respostas HTTP.
- `retention_until` é definido em 5 anos a partir do envio; `expires_at` acompanha a validade da CNH. A exclusão/limpeza automatizada após a retenção ainda depende de rotina agendada (pendência).
- Visualização somente via `GET /api/couriers/documents/:documentId/download`, autenticado: o próprio entregador (`courier_documents.read_own`) ou administrador com `courier_documents.review`. Clientes e outros entregadores recebem `404` e tentativas são auditadas.
- Respostas do download enviam `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff` e `Content-Disposition: attachment`. Downloads de administradores são auditados (`courier.document_downloaded`).

## Endpoints do Entregador
| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/api/couriers/register` | Público | Cadastro completo com criação de usuário `courier` |
| POST | `/api/couriers/register-authenticated` | Autenticado | Vincula cadastro de entregador a conta existente |
| GET | `/api/couriers/me` | `couriers.manage_own` | Perfil, veículo, recebimento, lojas vinculadas, documentos e pendências |
| PATCH | `/api/couriers/me` | `couriers.manage_own` | Atualiza dados permitidos do perfil |
| GET | `/api/couriers/me/approval` | `couriers.manage_own` | Estado de aprovação, motivo, correções e pendências |
| PATCH | `/api/couriers/me/availability` | `couriers.manage_own` | Alterna online/offline e disponibilidade (somente aprovados) |
| POST | `/api/couriers/me/resubmit` | `couriers.manage_own` | Reenvia cadastro `rejected`/`under_review` sem pendências |
| GET | `/api/couriers/me/offers` | `courier_deliveries.manage_own` | Lista ofertas pendentes elegíveis |
| POST | `/api/couriers/me/offers/:offerId/accept` | `courier_deliveries.manage_own` | Aceita oferta e atribui a entrega |
| POST | `/api/couriers/me/offers/:offerId/decline` | `courier_deliveries.manage_own` | Recusa oferta |
| GET | `/api/couriers/me/deliveries` | `courier_deliveries.manage_own` | Lista entregas do entregador |
| GET | `/api/couriers/me/deliveries/current` | `courier_deliveries.manage_own` | Entrega atual com etapas (`delivery_status_history`) |
| GET | `/api/couriers/me/deliveries/:deliveryId` | `courier_deliveries.manage_own` | Detalhe de entrega própria |
| GET | `/api/couriers/me/earnings` | `courier_deliveries.manage_own` | Resumo de ganhos entregues e ativos |
| GET | `/api/couriers/me/history` | `courier_deliveries.manage_own` | Histórico de entregas concluídas/canceladas/falhas |
| GET | `/api/couriers/me/reviews` | `courier_deliveries.manage_own` | Avaliações recebidas e média |
| GET | `/api/couriers/me/documents` | `courier_documents.read_own` | Metadados dos documentos próprios |
| POST | `/api/couriers/me/documents` | `couriers.manage_own` | Upload avulso de CNH ou foto de perfil |
| GET | `/api/couriers/documents/:documentId/download` | `courier_documents.read_own` ou `courier_documents.review` | Download privado com auditoria |

## Endpoints Administrativos (`/api/admin/couriers`, permissão `couriers.approve`)
| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/admin/couriers` | Lista com busca e filtros por estado e modalidade |
| GET | `/api/admin/couriers/:courierId` | Detalhe completo, documentos, pendências, vínculos, recebimento mascarado e histórico |
| GET | `/api/admin/couriers/:courierId/approval-history` | Histórico completo de aprovação |
| POST | `/api/admin/couriers/:courierId/review` | Move `pending` para `under_review` |
| POST | `/api/admin/couriers/:courierId/approve` | Aprova (opcionalmente `verifyDocumentIds`; se omitido verifica todos os documentos ativos) |
| POST | `/api/admin/couriers/:courierId/reject` | Rejeita com motivo obrigatório e orientações de correção |
| POST | `/api/admin/couriers/:courierId/request-corrections` | Solicita correções mantendo/movendo para `under_review` |
| POST | `/api/admin/couriers/:courierId/suspend` | Suspende com motivo, zera disponibilidade e notifica |
| POST | `/api/admin/couriers/:courierId/reactivate` | Reativa suspenso para `approved` (sem religar disponibilidade) |
| POST | `/api/admin/couriers/:courierId/documents/:documentId/verify` | Marca documento como verificado pelo administrador |
| POST | `/api/admin/couriers/:courierId/stores` | Vincula loja ao entregador |
| DELETE | `/api/admin/couriers/:courierId/stores/:storeId` | Desvincula loja do entregador |

## Disponibilidade e Ofertas
- Apenas entregador `approved` pode ativar `is_online`/`is_available`; tentativa de não aprovado retorna `403` e registra auditoria `courier.availability_denied` com o motivo (`status_pending`, `status_under_review`, `status_rejected`, `status_suspended`).
- `GET /api/couriers/me/offers` retorna `eligible: false` com motivo (`status_*`, `courier_offline`, `courier_unavailable`) e lista vazia quando o entregador não pode receber ofertas.
- Aceite/recusa exigem entregador aprovado, online e disponível e oferta pendente e não expirada; caso contrário retornam `403`/`400` e registram auditoria.
- O aceite atualiza `delivery_offers`, atribui `deliveries.courier_id`, muda a entrega para `accepted`, cria `delivery_assignments` e `delivery_status_history` e cancela outras ofertas pendentes da mesma entrega.
- Entregador `suspended` não pode ficar online, não lista ofertas e não consegue aceitar ofertas já existentes. A reativação volta para `approved` com disponibilidade desligada.

## Tabelas Utilizadas
- `courier_profiles`, `courier_vehicles`, `courier_payout_info`, `courier_registration_requests`
- `courier_documents`, `courier_approval_history`, `store_couriers`
- `delivery_offers`, `deliveries`, `delivery_assignments`, `delivery_status_history`
- `reviews`, `notifications`, `admin_records`, `audit_logs`, `users`, `user_roles`, `consents`, `stores`

## Testes Executados
- `npx prisma validate`, `npx prisma migrate deploy` (12 migrações, incluindo `20261222001200_courier_onboarding_and_approval`), `npx prisma generate` e `npx prisma migrate diff` sem diferenças.
- `seed.sql` e `schema_integrity_test.sql` executados com sucesso no banco de teste (5 papéis, 42 permissões, 80 vínculos).
- `npm run typecheck` e `npm run build`: aprovados.
- `npm test` (`auth.e2e-spec.ts`, `security.e2e-spec.ts`, `stores.e2e-spec.ts`, `couriers.e2e-spec.ts`): **51/51 testes E2E aprovados** (4 suítes), sendo 15 cenários da suíte `couriers.e2e-spec.ts`:
  1. cadastro válido de entregador da plataforma (status `pending`, documentos privados, consentimentos, solicitação, histórico, notificação, login);
  2. cadastro incompleto ou com dados inválidos rejeitado no servidor (campos, termos, idade, CPF, CNH vencida, veículo, modalidade, lojas, recebimento);
  3. documento ausente ou tipo não permitido no cadastro inicial;
  4. documento inválido (base64, assinatura binária, tipo ou foto em PDF);
  5. análise administrativa, verificação de documentos, aprovação e ativação de disponibilidade somente após aprovação;
  6. rejeição com motivo, histórico, bloqueio de online e reenvio;
  7. solicitação de correção, pendência de documento, bloqueio de reenvio incompleto, novo upload e nova aprovação;
  8. suspensão com motivo, queda de disponibilidade e histórico;
  9. reativação para `approved` sem religar disponibilidade, oferta aceita, entrega atual com etapas, lista de entregas e recusa de oferta;
  10. entregador não aprovado não fica online, não recebe ofertas e a negativa é auditada;
  11. entregador suspenso não recebe novas ofertas nem aceita oferta existente;
  12. entregador exclusivo de loja não acessa ofertas/entregas de outra loja e vínculo administrativo de nova loja;
  13. proteção dos documentos privados (sem URL pública, sem `storage_key`, bloqueio de cliente/outro entregador, download do titular e do revisor com auditoria e cabeçalhos seguros);
  14. conta existente (cliente) vinculada ao cadastro de entregador sem novo usuário;
  15. exigência de requisitos legais de motofrete (CNH A/AB, placa, 21 anos, EAR, curso, autorização municipal e 2 anos de categoria) antes da aprovação.

## Proteção de Credenciais e Inspeção (F12)
- A API não expõe senha, hash ou chaves em respostas de cadastro, login, renovação ou perfil; erros de login não ecoam credenciais.
- Todas as respostas recebem `Cache-Control: no-store`, `Pragma: no-cache` e `X-Content-Type-Options: nosniff`; o cabeçalho `X-Powered-By` é desativado (mídia pública sobrescreve o cache quando necessário).
- `.gitignore` bloqueia `.env` e variantes (exceto `.env.example`), chaves/certificados, arquivos de credenciais, dumps, uploads, armazenamento privado, logs e builds.
- O frontend ainda não existe (Etapa 11). As regras para o formulário de login (campo `type="password"`, `autocomplete="current-password"`, sem pré-preenchimento, sem credenciais no HTML/JS, sem `console.log`, token fora de `localStorage`) estão em `docs/ARQUITETURA.md`.

## Pendências e Riscos Externos
- Validação oficial de CNH/observação EAR junto à SENATRAN/Denatran ou órgão estadual e confirmação de autorização municipal de motofrete: não há integração externa; por enquanto são declarações conferidas manualmente na análise.
- Política de retenção: `retention_until` e `expires_at` são gravados, mas a exclusão física automática após o prazo ainda depende de job agendado.
- Recebimentos: o painel expõe dados mascarados e resumo de ganhos; transferências/splits reais dependem da integração com o provedor de pagamentos.
- Disparo externo de notificações (e-mail/push/WebSocket) será conectado nas etapas de notificações/entregas; os registros já são gravados em `notifications`.
- Interface web/mobile do cadastro e dos painéis será implementada nas etapas de frontend.
