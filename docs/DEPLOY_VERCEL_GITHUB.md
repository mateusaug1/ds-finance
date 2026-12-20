# Guia de Deploy — Vercel, GitHub e Firebase

## 1. Configuração do Firebase

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. Ative **Authentication** com os provedores **E-mail/Senha** e **Google**.
3. Crie o banco **Cloud Firestore** em modo produção.
4. Publique as regras e índices incluídos neste projeto:
   - `firestore.rules`
   - `firestore.indexes.json`
5. Em **Configurações do Projeto > Contas de Serviço**, gere uma chave privada do **Firebase Admin SDK** (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`).
6. Em **Configurações do Projeto > Seus aplicativos (Web)**, copie as chaves públicas (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`).

## 2. Variáveis de Ambiente na Vercel

No painel da Vercel (**Project Settings > Environment Variables**), adicione:

### Públicas (Frontend)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_APP_ID`

### Privadas (Backend / Serverless Functions)
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (mantenha `\n` nas quebras de linha)
- `ADMIN_EMAILS` (ex.: `seuemail@dominio.com`)
- `SETTINGS_ENCRYPTION_KEY` (string aleatória com 32+ caracteres)
- `AI_MODEL_NAME`, `AI_PROVIDER`, `AI_API_ENDPOINT`, `AI_API_KEY`, `AI_MODEL_ID`, `AI_API_FORMAT`, `AI_EXTRA_PARAMETERS`
- `MERCADO_LIVRE_CLIENT_ID`, `MERCADO_LIVRE_CLIENT_SECRET`
- `PAYMENT_PROVIDER`, `PAYMENT_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET`, `APP_BASE_URL`

## 3. GitHub Actions Secrets (Opcional para CI/CD)

Em **GitHub Repository > Settings > Secrets and variables > Actions**, cadastre `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` e as variáveis `VITE_FIREBASE_*` caso utilize pipeline automatizado no GitHub Actions.

> **Importante**: Nunca faça commit de `.env`, `.env.local` ou chaves privadas no GitHub.
