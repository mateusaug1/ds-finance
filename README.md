# DS Finance

**Controle seu dinheiro. Organize seu futuro.**

Plataforma completa de finanças pessoais pertencente à marca **DS**, desenvolvida com HTML5, CSS3, JavaScript (Vite), Node.js (Vercel Serverless Functions), Firebase Authentication, Cloud Firestore e integrações com provedores de IA configuráveis e Mercado Livre.

## Funcionalidades Principais

- **Autenticação Firebase**: Cadastro com e-mail/senha e aceite de termos, login com Google (sem duplicação de perfil no Firestore), recuperação de senha, persistência de sessão e proteção de rotas privadas.
- **Dashboard Financeiro**: Saldo total, receitas e despesas do mês, saldo disponível, gráficos interativos (evolução financeira, receitas vs despesas, categorias), últimas transações, metas, contas próximas do vencimento, filtro por período/mês e botão de ocultar valores.
- **Controle Financeiro**: Gestão completa de receitas e despesas com categorias dedicadas, recorrência, forma de pagamento, pesquisa, filtros, transferência entre contas e exportação CSV/PDF (Pro).
- **Planejamento Financeiro**: Orçamento mensal, limites de gastos com alertas automáticos, metas financeiras, controle de assinaturas, contas recorrentes e previsão de saldo.
- **DS AI (Inteligência Artificial Configurável)**: Chat integrado aos dados autorizados do usuário com histórico no Firestore. Suporta qualquer provedor compatível com OpenAI (`/chat/completions`) ou Anthropic (`/messages`) configurado pelo administrador.
- **DS Shopping (Mercado Livre)**: Pesquisa de produtos na API oficial do Mercado Livre, comparação lado a lado, favoritos, histórico e **Compra Inteligente** (impacto no orçamento e saldo restante).
- **Planos Free e Pro (R$ 9,90/mês)**: Validação de assinatura exclusivamente no backend via webhooks assinados por HMAC.
- **Painel Administrativo**: Protegido no backend para gerenciar usuários, assinaturas, configurações de IA (com teste de conexão), Mercado Livre e gateway de pagamento.

## Estrutura do Projeto

```text
ds-finance/
├── api/                     # Backend Node.js / Vercel Functions
│   ├── _lib/                # Auth middleware, AI client, Mercado Livre, Pagamentos, Crypto
│   ├── index.js             # Roteador principal /api/*
│   └── dev-server.js        # Servidor HTTP local para desenvolvimento
├── docs/                    # Documentação de IA e Deploy
├── src/                     # Frontend modular (HTML5, CSS3, JS)
│   ├── pages/               # Auth, Dashboard, Finanças, Planejamento, DS AI, Shopping, Planos, Admin, Configurações
│   ├── services/            # Firebase Web SDK, API Client, Firestore CRUD
│   ├── styles/              # Tokens (tema claro/escuro), componentes e páginas
│   └── utils/               # Formatação BR, exportação CSV/PDF, SweetAlert2 e modais
├── tests/                   # Testes automatizados (node --test)
├── firestore.rules          # Regras de segurança do Cloud Firestore
├── firestore.indexes.json   # Índices compostos do Firestore
├── vercel.json              # Configuração de build e rewrites na Vercel
├── .env.example             # Modelo de variáveis de ambiente públicas e privadas
└── package.json
```

## Instalação Local

```bash
npm install
cp .env.example .env.local
```

Preencha `.env.local` com suas credenciais do Firebase. Em seguida:

```bash
# Terminal 1: API local (porta 3001)
npm run start:api

# Terminal 2: Frontend Vite (porta 5173)
npm run dev
```

## Testes e Build de Produção

```bash
npm test
npm run build
```

## Documentação Adicional

- [Configuração da DS AI](docs/AI_CONFIGURATION.md)
- [Guia de Deploy na Vercel e GitHub](docs/DEPLOY_VERCEL_GITHUB.md)
