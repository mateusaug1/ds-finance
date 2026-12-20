import crypto from 'node:crypto';
import { decryptSecret, encryptSecret, maskSecret } from './crypto.js';

export const CAKTO_DEFAULT_CHECKOUT_URL = 'https://pay.cakto.com.br/37i95ke_1511305';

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
    provider: process.env.PAYMENT_PROVIDER || 'cakto',
    secretKey: process.env.PAYMENT_SECRET_KEY || '',
    webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || '',
    checkoutUrl: process.env.PAYMENT_CHECKOUT_URL || CAKTO_DEFAULT_CHECKOUT_URL,
    appBaseUrl: process.env.APP_BASE_URL || ''
  };
  if (!db) return fallback;

  try {
    const snap = await db.collection('system_settings').doc('payment_config').get();
    if (!snap.exists) return fallback;
    const data = snap.data() || {};
    return {
      provider: data.provider && data.provider !== 'mercadopago' ? data.provider : fallback.provider,
      secretKey: data.encryptedSecretKey
        ? decryptSecret(data.encryptedSecretKey) || fallback.secretKey
        : fallback.secretKey,
      webhookSecret: data.encryptedWebhookSecret
        ? decryptSecret(data.encryptedWebhookSecret) || fallback.webhookSecret
        : fallback.webhookSecret,
      checkoutUrl: data.checkoutUrl || fallback.checkoutUrl,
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
    provider: String(input.provider || 'cakto').trim() || 'cakto',
    checkoutUrl: String(input.checkoutUrl || current.checkoutUrl || CAKTO_DEFAULT_CHECKOUT_URL).trim(),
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
    checkoutUrl: payload.checkoutUrl,
    appBaseUrl: payload.appBaseUrl,
    hasSecretKey: Boolean(nextSecret),
    maskedSecretKey: nextSecret ? maskSecret(nextSecret) : '',
    hasWebhookSecret: Boolean(nextWebhook),
    maskedWebhookSecret: nextWebhook ? maskSecret(nextWebhook) : '',
    updatedAt: payload.updatedAt
  };
}

/**
 * Valida assinatura HMAC-SHA256 dos webhooks da Cakto.
 * Headers esperados:
 *   X-Cakto-Timestamp: <timestamp>
 *   X-Cakto-Signature: v1=<hmac-sha256>
 * Algoritmo: HMAC-SHA256(secret, "{timestamp}.{rawBody}")
 */
export function verifyCaktoWebhookSignature(rawBody, timestampHeader, signatureHeader, webhookSecret) {
  if (!webhookSecret || !timestampHeader || !signatureHeader) return false;

  const sigStr = String(signatureHeader).trim();
  if (!sigStr.startsWith('v1=')) return false;

  const receivedHex = sigStr.slice(3).trim().toLowerCase();
  if (!receivedHex) return false;

  const timestamp = String(timestampHeader).trim();
  const signedPayload = `${timestamp}.${rawBody}`;

  const expectedHex = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload)
    .digest('hex')
    .toLowerCase();

  const sigBuf = Buffer.from(receivedHex, 'utf8');
  const expBuf = Buffer.from(expectedHex, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

/**
 * Extrai e normaliza os dados de um payload de webhook da Cakto.
 */
export function parseCaktoWebhookPayload(payload) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const data = root.data && typeof root.data === 'object' ? root.data : root;

  const event = String(root.event || root.type || data.event || '').trim().toLowerCase();

  const rawCustomer = data.customer || data.buyer || root.customer || root.buyer || {};
  const customer = {
    email: String(rawCustomer.email || data.email || '').trim().toLowerCase(),
    name: String(rawCustomer.name || rawCustomer.fullName || data.name || '').trim(),
    cpf: String(rawCustomer.cpf || rawCustomer.docNumber || rawCustomer.document || '').trim()
  };

  const rawSub = data.subscription && typeof data.subscription === 'object' ? data.subscription : {};
  const startDate = rawSub.startDate || rawSub.createdAt || data.paidAt || data.createdAt || new Date().toISOString();
  const nextBillingDate =
    rawSub.nextBillingDate ||
    rawSub.next_payment_date ||
    rawSub.nextChargeAt ||
    data.nextBillingDate ||
    null;

  const subscription = {
    id: String(rawSub.id || data.subscriptionId || data.id || root.id || '').trim(),
    status: String(rawSub.status || data.status || '').trim().toLowerCase(),
    amount: Number(rawSub.amount ?? data.amount ?? 9.9),
    startDate,
    nextBillingDate
  };

  const userIdHint = String(
    data.userId ||
    root.userId ||
    data.metadata?.uid ||
    data.sck ||
    (data.external_reference ? String(data.external_reference).split(':')[0] : '') ||
    ''
  ).trim();

  return {
    event,
    customer,
    subscription,
    userIdHint
  };
}

export async function resolveUserIdFromWebhook(db, parsed) {
  if (!db || !parsed) return '';
  if (parsed.userIdHint) {
    return parsed.userIdHint;
  }
  if (parsed.customer?.email) {
    const snap = await db
      .collection('users')
      .where('email', '==', parsed.customer.email.toLowerCase())
      .limit(1)
      .get();
    if (!snap.empty) {
      return snap.docs[0].id;
    }
  }
  return '';
}

export async function createProCheckoutSession(user, paymentConfig) {
  const checkoutUrl =
    paymentConfig?.checkoutUrl ||
    process.env.PAYMENT_CHECKOUT_URL ||
    CAKTO_DEFAULT_CHECKOUT_URL;

  return {
    configured: true,
    provider: 'cakto',
    sessionId: `cakto_${user?.uid || crypto.randomUUID()}`,
    checkoutUrl,
    plan: PLANS.pro
  };
}

export async function updateUserSubscription(
  db,
  {
    userId,
    plan,
    status,
    provider,
    externalId,
    startDate,
    nextBillingDate,
    amount,
    customer
  }
) {
  if (!db || !userId) return;
  const now = new Date().toISOString();
  const isActivePro = plan === 'pro' && status === 'active';

  const subscriptionDoc = {
    userId,
    plan: isActivePro ? 'pro' : 'free',
    priceBRL: isActivePro ? (Number.isFinite(Number(amount)) ? Number(amount) : 9.9) : 0,
    status,
    provider: provider || 'cakto',
    externalId: externalId || '',
    updatedAt: now
  };

  if (startDate) subscriptionDoc.startDate = startDate;
  if (nextBillingDate) subscriptionDoc.nextBillingDate = nextBillingDate;
  if (customer && (customer.email || customer.name || customer.cpf)) {
    subscriptionDoc.customer = {
      email: customer.email || '',
      name: customer.name || '',
      cpf: customer.cpf || ''
    };
  }

  await db.collection('subscriptions').doc(userId).set(subscriptionDoc, { merge: true });

  await db.collection('users').doc(userId).set(
    {
      plan: isActivePro ? 'pro' : 'free',
      subscriptionStatus: status,
      updatedAt: now
    },
    { merge: true }
  );
}
