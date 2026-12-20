import crypto from 'node:crypto';
import { decryptSecret, encryptSecret, maskSecret } from './crypto.js';

export const PLANS = {
  free: {
    id: 'free',
    name: 'DS Finance Free',
    priceBRL: 0,
    maxGoals: 2,
    historyDays: 30,
    aiMonthlyLimit: 15
  },
  pro: {
    id: 'pro',
    name: 'DS Finance Pro',
    priceBRL: 9.9,
    maxGoals: Infinity,
    historyDays: Infinity,
    aiMonthlyLimit: 500
  }
};

export async function loadPaymentConfig(db) {
  const fallback = {
    provider: process.env.PAYMENT_PROVIDER || 'mercadopago',
    secretKey: process.env.PAYMENT_SECRET_KEY || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
    appBaseUrl: process.env.APP_BASE_URL || ''
  };
  if (!db) return fallback;

  try {
    const snap = await db.collection('system_settings').doc('payment_config').get();
    if (!snap.exists) return fallback;
    const data = snap.data() || {};
    return {
      provider: data.provider || fallback.provider,
      secretKey: data.encryptedSecretKey
        ? decryptSecret(data.encryptedSecretKey) || fallback.secretKey
        : fallback.secretKey,
      webhookSecret: data.encryptedWebhookSecret
        ? decryptSecret(data.encryptedWebhookSecret) || fallback.webhookSecret
        : fallback.webhookSecret,
      appBaseUrl: data.appBaseUrl || fallback.appBaseUrl,
      updatedAt: data.updatedAt || null
    };
  } catch {
    return fallback;
  }
}

export async function savePaymentConfig(db, input) {
  const current = await loadPaymentConfig(db);
  const nextSecret = input.secretKey && !input.secretKey.includes('••••')
    ? input.secretKey.trim()
    : current.secretKey;
  const nextWebhook = input.webhookSecret && !input.webhookSecret.includes('••••')
    ? input.webhookSecret.trim()
    : current.webhookSecret;

  const payload = {
    provider: String(input.provider || 'mercadopago').trim(),
    appBaseUrl: String(input.appBaseUrl || '').trim(),
    encryptedSecretKey: nextSecret ? encryptSecret(nextSecret) : '',
    encryptedWebhookSecret: nextWebhook ? encryptSecret(nextWebhook) : '',
    updatedAt: new Date().toISOString()
  };

  if (db) {
    await db.collection('system_settings').doc('payment_config').set(payload, { merge: true });
  }

  return {
    provider: payload.provider,
    appBaseUrl: payload.appBaseUrl,
    hasSecretKey: Boolean(nextSecret),
    maskedSecretKey: nextSecret ? maskSecret(nextSecret) : '',
    hasWebhookSecret: Boolean(nextWebhook),
    maskedWebhookSecret: nextWebhook ? maskSecret(nextWebhook) : '',
    updatedAt: payload.updatedAt
  };
}

export function verifyWebhookSignature(rawBody, signatureHeader, webhookSecret) {
  if (!webhookSecret || !signatureHeader) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  const sigBuf = Buffer.from(String(signatureHeader).replace(/^sha256=/, ''), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function createProCheckoutSession(user, paymentConfig) {
  if (!paymentConfig.secretKey) {
    return {
      configured: false,
      message: 'Gateway de pagamento ainda não configurado pelo administrador.',
      plan: PLANS.pro
    };
  }

  const baseUrl = paymentConfig.appBaseUrl || 'https://dsfinance.vercel.app';
  const sessionId = `ds_sub_${crypto.randomUUID()}`;

  if (paymentConfig.provider === 'mercadopago') {
    const resp = await fetch('https://api.mercadopago.com/preapproval', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${paymentConfig.secretKey}`
      },
      body: JSON.stringify({
        reason: 'DS Finance Pro — Assinatura Mensal',
        external_reference: `${user.uid}:${sessionId}`,
        payer_email: user.email,
        auto_recurring: {
          frequency: 1,
          frequency_type: 'months',
          transaction_amount: 9.9,
          currency_id: 'BRL'
        },
        back_url: `${baseUrl}/?checkout=return`
      })
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Erro ao criar assinatura no Mercado Pago: HTTP ${resp.status} ${errText.slice(0, 140)}`);
    }

    const data = await resp.json();
    return {
      configured: true,
      provider: 'mercadopago',
      sessionId: data.id || sessionId,
      checkoutUrl: data.init_point || data.sandbox_init_point
    };
  }

  // Generic Stripe-compatible or custom gateway
  const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${paymentConfig.secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      mode: 'subscription',
      'success_url': `${baseUrl}/?checkout=success`,
      'cancel_url': `${baseUrl}/?checkout=cancel`,
      'client_reference_id': user.uid,
      'customer_email': user.email,
      'line_items[0][price_data][currency]': 'brl',
      'line_items[0][price_data][unit_amount]': '990',
      'line_items[0][price_data][recurring][interval]': 'month',
      'line_items[0][price_data][product_data][name]': 'DS Finance Pro',
      'line_items[0][quantity]': '1'
    }).toString()
  });

  if (!resp.ok) {
    throw new Error(`Erro ao iniciar checkout no gateway (${resp.status}).`);
  }

  const data = await resp.json();
  return {
    configured: true,
    provider: paymentConfig.provider,
    sessionId: data.id || sessionId,
    checkoutUrl: data.url
  };
}

export async function updateUserSubscription(db, { userId, plan, status, provider, externalId }) {
  if (!db || !userId) return;
  const now = new Date().toISOString();
  const isActivePro = plan === 'pro' && status === 'active';

  await db.collection('subscriptions').doc(userId).set(
    {
      userId,
      plan: isActivePro ? 'pro' : 'free',
      priceBRL: isActivePro ? 9.9 : 0,
      status,
      provider: provider || 'manual',
      externalId: externalId || '',
      updatedAt: now
    },
    { merge: true }
  );

  await db.collection('users').doc(userId).set(
    {
      plan: isActivePro ? 'pro' : 'free',
      subscriptionStatus: status,
      updatedAt: now
    },
    { merge: true }
  );
}
