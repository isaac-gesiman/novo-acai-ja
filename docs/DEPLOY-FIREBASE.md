# Publicação — Firebase Hosting (página estática)

## Projeto
- **ID do projeto Firebase:** `novo-acai-ja` (arquivo `.firebaserc`)
- **URL pública:** https://novo-acai-ja.web.app
- **Console:** https://console.firebase.google.com/project/novo-acai-ja/overview

## O que está publicado
Apenas a página estática de apresentação em `firebase-public/` (`index.html`, `404.html`, `styles.css` e `assets/LogoNovoAcaiJa.jpeg`), em português brasileiro, usando a logo oficial e a identidade roxa. A página:
- não possui JavaScript, formulários, login ou senha;
- não contém chaves, credenciais ou dados pessoais;
- usa `Content-Security-Policy` com `script-src 'none'` e `form-action 'self'`;
- envia `Cache-Control: no-cache, no-store, must-revalidate` para HTML/CSS e `public, max-age=3600` para `/assets/**`;
- envia `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` e `Permissions-Policy` restritiva (configurados em `firebase.json`).

## Como publicar novamente
Requer estar autenticado no Firebase CLI (o login é feito no navegador, nunca por token no repositório):

```bash
npx firebase-tools login
npx firebase-tools deploy --only hosting --project novo-acai-ja
```

## O que ainda não está no Firebase
- **Frontend real (Etapa 11):** será publicado no Hosting quando existir.
- **API NestJS + PostgreSQL:** o Hosting só serve arquivos estáticos. Para publicar a API seria necessário Cloud Functions (2ª geração) ou Cloud Run, com PostgreSQL gerenciado (Cloud SQL ou equivalente) e variáveis de ambiente configuradas como secrets — exige plano Blaze e decisões de custo/credenciais.
- **Documentos privados de entregadores:** hoje ficam em `PRIVATE_STORAGE_DIR` local; em nuvem precisariam migrar para um bucket privado (Cloud Storage) com regras de acesso e retenção.
- **Credenciais:** nenhuma chave do Firebase, service account ou `.env` deve ser versionada; `.gitignore` bloqueia `.firebase/`, `*firebase-adminsdk*.json`, `.env` e chaves.
