import { decryptSecret, encryptSecret, maskSecret } from './crypto.js';

const ML_API_BASE = 'https://api.mercadolibre.com';
let cachedToken = { accessToken: '', expiresAt: 0 };

export async function loadMercadoLivreConfig(db) {
  const fallback = {
    clientId: process.env.MERCADO_LIVRE_CLIENT_ID || '',
    clientSecret: process.env.MERCADO_LIVRE_CLIENT_SECRET || ''
  };
  if (!db) return fallback;

  try {
    const snap = await db.collection('system_settings').doc('mercadolivre_config').get();
    if (!snap.exists) return fallback;
    const data = snap.data() || {};
    return {
      clientId: data.clientId || fallback.clientId,
      clientSecret: data.encryptedClientSecret
        ? decryptSecret(data.encryptedClientSecret) || fallback.clientSecret
        : fallback.clientSecret,
      updatedAt: data.updatedAt || null
    };
  } catch {
    return fallback;
  }
}

export async function saveMercadoLivreConfig(db, input) {
  const current = await loadMercadoLivreConfig(db);
  const nextSecret = input.clientSecret && !input.clientSecret.includes('••••')
    ? input.clientSecret.trim()
    : current.clientSecret;

  const payload = {
    clientId: String(input.clientId || '').trim(),
    encryptedClientSecret: nextSecret ? encryptSecret(nextSecret) : '',
    updatedAt: new Date().toISOString()
  };

  if (db) {
    await db.collection('system_settings').doc('mercadolivre_config').set(payload, { merge: true });
  }
  cachedToken = { accessToken: '', expiresAt: 0 };

  return {
    clientId: payload.clientId,
    hasClientSecret: Boolean(nextSecret),
    maskedClientSecret: nextSecret ? maskSecret(nextSecret) : '',
    updatedAt: payload.updatedAt
  };
}

async function getAccessToken(config) {
  if (!config.clientId || !config.clientSecret) return null;
  if (cachedToken.accessToken && Date.now() < cachedToken.expiresAt - 60000) {
    return cachedToken.accessToken;
  }

  const params = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: config.clientId,
    client_secret: config.clientSecret
  });

  const resp = await fetch(`${ML_API_BASE}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  if (!resp.ok) return null;
  const data = await resp.json();
  if (data.access_token) {
    cachedToken = {
      accessToken: data.access_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 21600) * 1000
    };
    return cachedToken.accessToken;
  }
  return null;
}

export async function searchMercadoLivreProducts(query, config, limit = 16) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    throw new Error('Informe um termo para pesquisar produtos.');
  }

  const token = await getAccessToken(config).catch(() => null);
  const url = `${ML_API_BASE}/sites/MLB/search?q=${encodeURIComponent(cleanQuery)}&limit=${Math.min(Number(limit) || 16, 30)}`;
  const headers = {
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(url, { headers, signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`Erro na API do Mercado Livre (HTTP ${resp.status}).`);
    }
    const data = await resp.json();
    const results = Array.isArray(data.results) ? data.results : [];
    return results.map((item) => ({
      id: item.id,
      title: item.title,
      price: Number(item.price) || 0,
      currency: item.currency_id || 'BRL',
      thumbnail: (item.thumbnail || '').replace(/^http:/, 'https:'),
      permalink: item.permalink,
      condition: item.condition === 'new' ? 'Novo' : 'Usado',
      freeShipping: Boolean(item.shipping?.free_shipping),
      sellerNickname: item.seller?.nickname || 'Vendedor ML'
    }));
  } finally {
    clearTimeout(timer);
  }
}

export function calculateSmartPurchaseImpact({
  productPrice,
  availableBalance,
  monthlyBudgetLimit,
  monthlySpent,
  alternatives = []
}) {
  const price = Number(productPrice) || 0;
  const balance = Number(availableBalance) || 0;
  const budgetLimit = Number(monthlyBudgetLimit) || 0;
  const spent = Number(monthlySpent) || 0;

  const remainingBalance = balance - price;
  const budgetRemainingBefore = budgetLimit > 0 ? budgetLimit - spent : null;
  const budgetRemainingAfter = budgetLimit > 0 ? budgetLimit - (spent + price) : null;
  const budgetImpactPercent = budgetLimit > 0 ? Number(((price / budgetLimit) * 100).toFixed(1)) : null;

  let recommendation = 'viavel';
  let message = 'A compra cabe no seu saldo disponível atual.';

  if (remainingBalance < 0) {
    recommendation = 'inviavel';
    message = 'Atenção: este item ultrapassa seu saldo disponível atual.';
  } else if (budgetLimit > 0 && budgetRemainingAfter < 0) {
    recommendation = 'alerta_orcamento';
    message = 'Você tem saldo, mas esta compra ultrapassará seu orçamento mensal planejado.';
  } else if (balance > 0 && price / balance > 0.5) {
    recommendation = 'cautela';
    message = 'Esta compra consome mais de 50% do seu saldo disponível.';
  }

  const cheaperAlternatives = alternatives
    .filter((item) => Number(item.price) > 0 && Number(item.price) < price)
    .sort((a, b) => a.price - b.price)
    .slice(0, 4)
    .map((item) => ({
      id: item.id,
      title: item.title,
      price: item.price,
      savings: Number((price - item.price).toFixed(2)),
      permalink: item.permalink,
      thumbnail: item.thumbnail
    }));

  return {
    productPrice: price,
    availableBalance: balance,
    remainingBalance: Number(remainingBalance.toFixed(2)),
    monthlyBudgetLimit: budgetLimit,
    monthlySpent: spent,
    budgetRemainingBefore,
    budgetRemainingAfter,
    budgetImpactPercent,
    recommendation,
    message,
    cheaperAlternatives
  };
}
