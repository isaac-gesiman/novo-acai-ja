# Integrações Externas — Novo Açaí Já

## 1. E-mail Transacional (Etapa 03 — estrutura implementada, credenciais pendentes)
- **Uso:** recuperação de senha e confirmação de alteração de e-mail.
- **Implementação:** `apps/api/src/modules/mail/mail.service.ts` com `nodemailer`; envia via SMTP quando `SMTP_HOST` está definido (`SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`).
- **Desenvolvimento/teste:** sem `SMTP_HOST`, os e-mails são gravados como arquivos JSON em `MAIL_OUTBOX_DIR` (ou na pasta temporária do sistema quando `NODE_ENV` não é `production`). Em produção, a ausência de SMTP faz o envio falhar explicitamente, sem expor tokens em logs ou respostas.
- **Pendência:** o proprietário deve fornecer as credenciais SMTP reais (host, porta, usuário, senha e remetente verificado) para ativar o envio em produção. Nenhuma credencial foi inventada ou incluída no repositório.

## 5. Firebase Hosting (página estática publicada)
- **Projeto:** `novo-acai-ja` — https://novo-acai-ja.web.app
- **Implementação:** `firebase.json`, `.firebaserc` e `firebase-public/` (página estática sem JavaScript, sem login/senha e sem dados sensíveis). Detalhes em `docs/DEPLOY-FIREBASE.md`.
- **Pendência:** hospedar o frontend real na Etapa 11; para hospedar a API seriam necessários Cloud Functions/Cloud Run + PostgreSQL gerenciado (Cloud SQL ou equivalente) + Cloud Storage para documentos privados, com plano Blaze e credenciais configuradas pelo proprietário.

## 6. Serviços previstos para as próximas etapas

1. **Pagamentos e Assinaturas (Etapa 05):**
   - Provedor a definir/configurar (ex.: Mercado Pago ou equivalente com suporte a assinaturas de lojas e pagamentos de pedidos).
   - **Pendência:** Credenciais de sandbox/produção e verificação oficial sobre split/repasse de taxa de entrega.

2. **Mapas, Geocodificação e Rotas (Etapa 08):**
   - **OpenStreetMap + Leaflet:** Exibição de mapas no frontend.
   - **Nominatim:** Geocodificação de endereços (respeitando política de uso, User-Agent e cache).
   - **OSRM:** Cálculo de rotas e distâncias.
   - **PostGIS:** Consultas espaciais de área de entrega.
   - **Pendência:** Definição de instâncias/provedores de produção para Nominatim e OSRM.

3. **Notificações Push (Etapa 13):**
   - **Pendência:** Configuração de credenciais (ex.: FCM) caso push nativo seja habilitado.

4. **Motofrete e recebimentos de entregadores (Etapa 06 — declarações implementadas, validação externa pendente):**
   - **Validação oficial de habilitação:** conferir CNH, categoria A/AB, observação EAR e tempo mínimo de categoria junto à SENATRAN/Denatran ou órgão estadual de trânsito (sem integração implementada; o sistema exige a conferência humana dos documentos e declarações).
   - **Autorização municipal de motofrete:** confirmar junto à prefeitura do município de atuação; por ora registrada como declaração em `motofrete_compliance`.
   - **Recebimentos de entregadores:** dados de Pix/transferência são armazenados mascarados e o painel exibe ganhos acumulados; repasses e splits reais dependem do provedor de pagamentos definido para a etapa financeira.
   - **Retenção de documentos:** o prazo de 5 anos é gravado em `retention_until`; falta rotina agendada de exclusão física e política formal de retenção/backup.
   - **Pendência:** credenciais/contratos de integração e definição formal da política de retenção pelo proprietário.

## 7. Catálogo e Ingredientes (Etapa 07 — sem integração externa nova)
- **Implementação:** catálogo de referência gerado localmente a partir de `assets/texturas_novo_acai_ja_atualizadas/` e persistência/configuração por loja no PostgreSQL; catálogo público servido pela própria API.
- **Sem credenciais pendentes:** a etapa não depende de provedores externos, mapas, pagamentos ou serviços de mídia.
- **Pendência de direitos:** fotos reais de produtos/marcas e uso comercial de nomes de terceiros exigem autorização/revisão do proprietário; as texturas atuais são prototípicas.
