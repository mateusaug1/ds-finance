# Configuração de Inteligência Artificial — DS AI

A DS AI foi projetada para não depender de nenhum provedor ou modelo fixo. O administrador pode alternar provedores diretamente em **Painel Administrativo > Configurações de IA** sem alterar o código do frontend.

## Campos Obrigatórios no Painel

1. **Nome do modelo**: Nome amigável exibido internamente (ex.: `Meu modelo IA`).
2. **Provedor**: Nome do provedor (ex.: `OpenAI`, `Anthropic`, `Groq`, `OpenRouter`, `Personalizado`).
3. **Endpoint da API**: URL base ou completa da API.
   - Para formato OpenAI: se a URL não terminar em `/chat/completions`, o backend acrescenta `/chat/completions` automaticamente.
   - Para formato Anthropic: se a URL não terminar em `/messages`, o backend acrescenta `/messages` automaticamente.
4. **API Key**: Chave secreta armazenada criptografada no Firestore (`system_settings/ai_config`) e **nunca** retornada ao frontend.
5. **Identificador do modelo**: ID exato exigido pelo provedor (ex.: `gpt-4o-mini`, `claude-3-5-sonnet-20241022`, `llama-3.3-70b-versatile`).
6. **Formato da API**:
   - `openai`: envia `Authorization: Bearer <API_KEY>` e payload padrão `/chat/completions`.
   - `anthropic`: envia `x-api-key: <API_KEY>`, `anthropic-version: 2023-06-01` e payload padrão `/messages`.
7. **Parâmetros extras (JSON, opcional)**: Objeto JSON mesclado na requisição (ex.: `{"temperature": 0.4, "max_tokens": 1200}`). Também aceita `headers` customizados se o provedor exigir cabeçalhos adicionais.

## Teste de Conexão

Use o botão **Testar Conexão** no painel administrativo para validar endpoint, autenticação, formato e latência antes de salvar.

## Limites de Uso e Integração com Pagamentos (Cakto)

- **Plano Free**: limite de 15 mensagens mensais no DS AI (`users/{uid}/usage/{YYYY-MM}`).
- **Plano DS Finance Pro (R$ 9,90/mês)**: limite ampliado (500 mensagens/mês), liberado automaticamente quando o webhook da Cakto (`/api/payments/webhook`) confirma `purchase_approved` e grava `plan: "pro"` e `subscriptionStatus: "active"` em `users/{uid}` e `subscriptions/{uid}`.
- **Configuração da Cakto**: defina `PAYMENT_PROVIDER=cakto`, `PAYMENT_WEBHOOK_SECRET` (apenas no servidor, nunca no frontend) e `PAYMENT_CHECKOUT_URL=https://pay.cakto.com.br/37i95ke_1511305` (também configurável via **Painel Administrativo > Gateway de Pagamentos**).
- Caso a assinatura seja reembolsada (`refund`), estornada (`chargeback`) ou cancelada (`subscription_canceled`), o backend altera `subscriptionStatus` e bloqueia imediatamente os recursos exclusivos Pro.
