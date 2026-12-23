# Etapa 03 — Autenticação e Gerenciamento de Usuários

## Objetivo
Implementar autenticação real e gerenciamento de usuários no backend do Novo Açaí Já sobre PostgreSQL/PostGIS + Prisma, com cadastro, login, sessões renováveis, recuperação de senha, alteração de e-mail com verificação, gestão de perfil, encerramento de conta, autorização por permissões e proteção contra abusos.

## Escopo Implementado
- API NestJS 11 em `apps/api/src/`, com prefixo global `api`.
- Banco atualizado pela migração `20261222000900_auth_hardening` e schema Prisma alinhado (77 tabelas de domínio).
- Módulos: `auth`, `users`, `mail`, `audit`, `health`, `prisma` e configuração/segurança em `common`.
- Perfis canônicos: `SUPER_ADMIN`, `STORE_ADMIN`, `STORE_EMPLOYEE`, `COURIER`, `CUSTOMER` (slugs `super_admin`, `store_admin`, `store_employee`, `courier`, `customer`). Um usuário pode ter múltiplos perfis; o perfil não concede permissões por si só, pois as permissões são carregadas do banco (`role_permissions`) a cada requisição.
- Script `npm run auth:bootstrap-admin` para criar/configurar o primeiro superadministrador a partir de variáveis de ambiente, sem credenciais no código.

## Endpoints
| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| GET | `/api/health` | Público | Verifica disponibilidade da API e do banco |
| POST | `/api/auth/register` | Público | Cadastro de cliente com aceite de termos/privacidade e consentimentos LGPD |
| POST | `/api/auth/login` | Público | Login por e-mail/senha com emissão de access token JWT e refresh token opaco |
| POST | `/api/auth/refresh` | Público | Rotaciona o refresh token e emite novo access token |
| POST | `/api/auth/logout` | Autenticado | Encerra a sessão atual (e, se informado, o refresh token correspondente) |
| POST | `/api/auth/logout-all` | Autenticado | Encerra todas as sessões do usuário |
| GET | `/api/auth/me` | Autenticado | Retorna dados públicos, perfis e permissões do usuário autenticado |
| POST | `/api/auth/forgot-password` | Público | Solicita recuperação de senha com resposta genérica (202) |
| POST | `/api/auth/reset-password` | Público | Redefine senha com token de uso único e revoga sessões antigas |
| POST | `/api/auth/confirm-email-change` | Público | Confirma novo e-mail por token de uso único |
| GET | `/api/users/me` | Autenticado | Consulta os próprios dados |
| PATCH | `/api/users/me` | Autenticado | Atualiza nome, telefone e URL da foto |
| POST | `/api/users/me/password` | Autenticado | Altera senha com confirmação da senha atual e revoga sessões |
| PATCH | `/api/users/me/email` | Autenticado | Solicita alteração de e-mail com senha atual e envio de link ao novo endereço |
| POST | `/api/users/me/closure` | Autenticado | Registra solicitação de encerramento de conta (`data_requests` tipo `deletion`, status `pending`) |
| GET | `/api/users` | `users.manage` | Lista usuários com paginação e busca, sem dados sensíveis |
| PUT | `/api/users/:id/roles` | `roles.manage` | Substitui os perfis do usuário, com auditoria e proteção do último `SUPER_ADMIN` ativo |
| PATCH | `/api/users/:id/status` | `users.manage` | Ativa, inativa ou suspende usuário, revogando sessões quando necessário |

## Segurança e Regras
- **Senhas:** Argon2id (`@node-rs/argon2`, memória 19.456 KiB, 2 iterações, paralelismo 1), política de 8 a 128 caracteres com letra e número, nunca armazenadas ou registradas em texto puro.
- **Access token:** JWT HS256 de curta duração (padrão 15 minutos) com `sub`, `sid`, `typ: access` e `jti`; segredo obrigatório com no mínimo 32 caracteres e bloqueio de valores de exemplo.
- **Refresh token:** opaco (`sessionId.segredo`), armazenado apenas como hash SHA-256 em `user_sessions`; rotação a cada renovação; reutilização de token antigo revoga a família de sessões (`family_id`) e gera auditoria.
- **Validação de sessão:** o guard global consulta o banco a cada requisição e rejeita sessão revogada/expirada, usuário excluído/inativo e token de tipo incorreto.
- **Cadastro:** e-mail normalizado em minúsculas, detecção de duplicidade sem diferenciar caixa, telefone normalizado em E.164 quando informado, `ValidationPipe` global com `whitelist` e `forbidNonWhitelisted` (campos como `profiles`/`status` são rejeitados), criação transacional de `users`, vínculo `customer`, `customer_profiles`, `customer_preferences` e consentimentos versionados.
- **Erros genéricos:** login inválido retorna a mesma mensagem para e-mail inexistente ou senha incorreta; recuperação de senha sempre retorna 202 com mensagem genérica.
- **Força bruta:** limitador global (`@nestjs/throttler`) e registro em `login_attempts`; bloqueio temporário por e-mail (5 falhas em 15 minutos) e por IP (20 falhas em 15 minutos), com auditoria.
- **Recuperação de senha:** token aleatório de 48 bytes, hash SHA-256 no banco, validade padrão de 30 minutos, invalidação de tokens anteriores, uso único e revogação de todas as sessões após redefinição.
- **Alteração de e-mail:** exige senha atual, verifica disponibilidade do novo endereço, envia link ao novo e-mail com token de uso único (30 minutos) e, após confirmação, atualiza `email_verified_at` e revoga sessões. Alterações de senha, redefinições de senha e alterações de e-mail também invalidam tokens pendentes do outro fluxo.
- **Perfil e encerramento:** o usuário só altera os próprios campos permitidos; `avatarUrl` aceita apenas `http`/`https`; encerramento exige senha e cria solicitação LGPD pendente, sem exclusão imediata.
- **Autorização administrativa:** `GET /api/users` e `PATCH /api/users/:id/status` exigem `users.manage`; `PUT /api/users/:id/roles` exige `roles.manage` (concedida apenas a `super_admin`). O último `SUPER_ADMIN` ativo não pode ser rebaixado nem desativado, e o administrador não pode desativar a própria conta por esse endpoint.
- **Auditoria:** eventos relevantes registrados em `audit_logs` (`auth.register`, `auth.login`, `auth.login_failed`, `auth.login_blocked`, `auth.logout`, `auth.logout_all`, `auth.password_reset_requested`, `auth.password_reset_completed`, `auth.refresh_reuse_detected`, `auth.email_change_requested`, `auth.email_changed`, `user.profile_updated`, `user.password_changed`, `user.account_closure_requested`, `user.roles_updated`, `user.status_updated`), sem senhas ou tokens.
- **Cabeçalhos e CORS:** `helmet`, CORS restrito por `CORS_ORIGINS`, tratamento global de exceções sem vazar detalhes internos, `trust proxy` configurável.
- **E-mail:** `nodemailer` via SMTP quando `SMTP_HOST` está definido; em desenvolvimento/teste sem SMTP, grava JSON em `MAIL_OUTBOX_DIR` (ou pasta temporária). Em produção, a ausência de SMTP impede o envio e não expõe tokens.

## Entregas
- `apps/api/src/main.ts`, `app.module.ts`, `app.setup.ts`, `config/env.validation.ts`.
- `apps/api/src/common/`: constantes, decorators, guards, filtros, utilitários de senha/token/requisição e validação.
- `apps/api/src/modules/auth/`, `users/`, `mail/`, `audit/`, `health/`.
- `apps/api/src/prisma/` e `apps/api/src/scripts/bootstrap-admin.ts`.
- `apps/api/tsconfig.json`, `tsconfig.build.json`, `jest.config.js`, `test/setup-env.ts`, `test/auth.e2e-spec.ts`.
- `apps/api/prisma/migrations/20261222000900_auth_hardening/`, atualização de `schema.prisma`, `seed.sql` e `schema_integrity_test.sql`.
- `apps/api/.env.example` atualizado.

## Resultado dos Testes
Ambiente: PostgreSQL 17.10 + PostGIS 3.7.0 portátil, Node.js 22.24.0, Prisma 6.19.3.

- `prisma migrate deploy`: 9 migrações aplicadas em banco vazio.
- `prisma migrate diff`: "No difference detected".
- `prisma validate`, `prisma generate`, `npm run typecheck` e `npm run build`: sucesso.
- Seed: 5 papéis canônicos, 25 permissões (incluindo `roles.manage`), 49 vínculos papel-permissão.
- `schema_integrity_test.sql`: aprovado com 77 tabelas de domínio.
- `npm run test:auth`: **24 testes E2E aprovados** contra PostgreSQL real, cobrindo:
  - health público e cadastro válido com consentimentos, hash Argon2id e perfil `CUSTOMER`;
  - cadastro inválido (termos/privacidade recusados, senha fraca, confirmação divergente, e-mail/nome/telefone inválidos, campos indevidos como `profiles`/`status`);
  - e-mail duplicado sem diferenciar maiúsculas/minúsculas;
  - login correto e incorreto com mensagem genérica idêntica para conta inexistente;
  - criação de sessão, hash do refresh token, rotação, detecção de reutilização e revogação de família;
  - logout com invalidação de access e refresh tokens;
  - sessão expirada e JWT expirado;
  - bloqueio por tentativas abusivas de login;
  - recuperação de senha com resposta genérica, token apenas para e-mail cadastrado, invalidação do token anterior, uso único, token expirado, revogação de sessões e troca efetiva da senha;
  - consulta/atualização de perfil (nome, telefone, foto) e rejeição de autoatribuição de perfil administrativo e campos protegidos;
  - alteração de senha com senha atual e encerramento de sessões;
  - alteração de e-mail com verificação no novo endereço, uso único e revogação de sessões;
  - solicitação de encerramento de conta idempotente e registro em `data_requests`;
  - exigência de autenticação, bloqueio de acesso indevido a recursos administrativos;
  - listagem administrativa sem exposição de hashes/tokens;
  - atribuição de múltiplos perfis com reflexo imediato no controle de acesso;
  - proteção do último `SUPER_ADMIN` ativo e atribuição autorizada de perfil administrativo;
  - suspensão com revogação de sessões, bloqueio de login e reativação;
  - rejeição de perfis e IDs inválidos.
- `npm run auth:bootstrap-admin`: execução validada em banco de teste, criando usuário ativo com papel `super_admin` e registro de auditoria.

## Fora do Escopo desta Etapa
- Módulos de lojas, entregadores, catálogo, pedidos, pagamentos, entregas, notificações e painel administrativo completo.
- Interface web e aplicativo Android (incluindo telas de autenticação).
- Envio real de e-mail em produção (depende de credenciais SMTP do proprietário).
- Exclusão/anonimização automática de contas (a solicitação fica pendente para análise da LGPD).
- Row Level Security no banco e limpeza automática de `login_attempts`/sessões expiradas.

## Pendências
- Configurar SMTP real em produção (`docs/INTEGRACOES.md`).
- Definir política de retenção/limpeza de `login_attempts` e sessões expiradas.
- Implementar, nas etapas seguintes, os módulos de negócio consumindo os guards e permissões já criados.
