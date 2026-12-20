import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

import { decryptSecret, encryptSecret, maskSecret } from '../api/_lib/crypto.js';
import {
  buildAiRequestPayload,
  extractAiTextResponse,
  resolveAiEndpoint,
  sanitizeAiConfigForClient
} from '../api/_lib/aiClient.js';
import { calculateSmartPurchaseImpact } from '../api/_lib/mercadoLivre.js';
import { verifyWebhookSignature } from '../api/_lib/payments.js';
import handler from '../api/index.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(k, v) { this.headers[k] = v; },
    end(chunk) { this.body = chunk ? String(chunk) : ''; }
  };
  return res;
}

test('Criptografia e mascaramento de chaves privadas', () => {
  const secret = 'test-encryption-key-32-characters';
  const raw = 'sk-live-1234567890abcdef';
  const encrypted = encryptSecret(raw, secret);
  assert.notEqual(encrypted, raw);
  assert.equal(decryptSecret(encrypted, secret), raw);
  assert.equal(maskSecret(raw), 'sk-l••••••••cdef');
});

test('AI Client: resolve endpoints e formata payloads OpenAI e Anthropic sem vazar chave ao cliente', () => {
  assert.equal(resolveAiEndpoint('https://api.openai.com/v1', 'openai'), 'https://api.openai.com/v1/chat/completions');
  assert.equal(resolveAiEndpoint('https://api.anthropic.com/v1', 'anthropic'), 'https://api.anthropic.com/v1/messages');

  const cfg = {
    modelName: 'Modelo Teste',
    provider: 'Personalizado',
    endpoint: 'https://api.openai.com/v1',
    apiKey: 'sk-secret-key-9999',
    modelId: 'gpt-4o-mini',
    format: 'openai',
    extraParameters: { temperature: 0.3 }
  };

  const sanitized = sanitizeAiConfigForClient(cfg);
  assert.equal(sanitized.hasApiKey, true);
  assert.ok(!JSON.stringify(sanitized).includes('sk-secret-key-9999'));

  const openAiReq = buildAiRequestPayload(cfg, [{ role: 'user', content: 'Oi' }], 'Sistema');
  assert.equal(openAiReq.headers.Authorization, 'Bearer sk-secret-key-9999');
  assert.equal(openAiReq.body.messages[0].role, 'system');

  const anthropicReq = buildAiRequestPayload({ ...cfg, format: 'anthropic', endpoint: 'https://api.anthropic.com/v1' }, [{ role: 'user', content: 'Oi' }], 'Sistema');
  assert.equal(anthropicReq.headers['x-api-key'], 'sk-secret-key-9999');
  assert.equal(anthropicReq.body.system, 'Sistema');

  assert.equal(extractAiTextResponse({ choices: [{ message: { content: 'Olá!' } }] }, 'openai'), 'Olá!');
  assert.equal(extractAiTextResponse({ content: [{ type: 'text', text: 'Olá Anthropic!' }] }, 'anthropic'), 'Olá Anthropic!');
});

test('Compra Inteligente: calcula impacto no saldo, orçamento e ordena alternativas mais baratas', () => {
  const impact = calculateSmartPurchaseImpact({
    productPrice: 500,
    availableBalance: 1200,
    monthlyBudgetLimit: 1000,
    monthlySpent: 600,
    alternatives: [
      { id: '1', title: 'Caro', price: 700, permalink: 'https://ml.com/1' },
      { id: '2', title: 'Barato', price: 350, permalink: 'https://ml.com/2' },
      { id: '3', title: 'Médio', price: 420, permalink: 'https://ml.com/3' }
    ]
  });

  assert.equal(impact.remainingBalance, 700);
  assert.equal(impact.recommendation, 'alerta_orcamento');
  assert.equal(impact.cheaperAlternatives.length, 2);
  assert.equal(impact.cheaperAlternatives[0].id, '2');
  assert.equal(impact.cheaperAlternatives[0].savings, 150);
});

test('Webhook de pagamento: valida assinatura HMAC SHA-256', () => {
  const secret = 'webhook_secret_123';
  const payload = JSON.stringify({ userId: 'u1', status: 'approved' });
  const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');

  assert.equal(verifyWebhookSignature(payload, validSig, secret), true);
  assert.equal(verifyWebhookSignature(payload, 'assinatura_invalida', secret), false);
});

test('API Router: /api/health responde 200 e rotas privadas exigem Bearer token', async () => {
  const healthRes = createMockRes();
  await handler({ url: '/api/health', method: 'GET', headers: {} }, healthRes);
  assert.equal(healthRes.statusCode, 200);
  const healthBody = JSON.parse(healthRes.body);
  assert.equal(healthBody.status, 'ok');

  const meRes = createMockRes();
  await handler({ url: '/api/auth/me', method: 'GET', headers: {} }, meRes);
  assert.equal(meRes.statusCode, 401);

  const adminRes = createMockRes();
  await handler({ url: '/api/admin/overview', method: 'GET', headers: {} }, adminRes);
  assert.equal(adminRes.statusCode, 401);

  const notFoundRes = createMockRes();
  await handler({ url: '/api/rota-inexistente', method: 'GET', headers: {} }, notFoundRes);
  assert.equal(notFoundRes.statusCode, 404);
});
