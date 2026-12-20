import { authenticateRequest, requireAdmin, requireProPlan } from './_lib/authMiddleware.js';
import { isFirebaseAdminConfigured } from './_lib/firebaseAdmin.js';
import {
  callConfiguredAi,
  loadAiConfig,
  sanitizeAiConfigForClient,
  saveAiConfig
} from './_lib/aiClient.js';
import {
  calculateSmartPurchaseImpact,
  loadMercadoLivreConfig,
  saveMercadoLivreConfig,
  searchMercadoLivreProducts
} from './_lib/mercadoLivre.js';
import {
  CAKTO_DEFAULT_CHECKOUT_URL,
  PLANS,
  createProCheckoutSession,
  loadPaymentConfig,
  parseCaktoWebhookPayload,
  resolveUserIdFromWebhook,
  savePaymentConfig,
  updateUserSubscription,
  verifyCaktoWebhookSignature
} from './_lib/payments.js';
import { maskSecret } from './_lib/crypto.js';
import { readJsonBody, sanitizeText, sendJson } from './_lib/validation.js';

function getPathname(req) {
  const rawUrl = req.url || '/';
  const idx = rawUrl.indexOf('?');
  return idx >= 0 ? rawUrl.slice(0, idx) : rawUrl;
}

function getQueryParams(req) {
  const url = new URL(req.url || '/', 'http://localhost');
  return url.searchParams;
}

async function buildUserFinancialContext(db, uid) {
  if (!db || !uid) return 'Sem dados financeiros carregados.';
  try {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [txSnap, budgetSnap, goalSnap] = await Promise.all([
      db.collection('transactions').where('userId', '==', uid).limit(200).get(),
      db.collection('budgets').where('userId', '==', uid).limit(50).get(),
      db.collection('goals').where('userId', '==', uid).limit(30).get()
    ]);

    let totalBalance = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    const categoryTotals = {};

    txSnap.forEach((doc) => {
      const t = doc.data();
      const amount = Number(t.amount) || 0;
      const isIncome = t.type === 'income';
      totalBalance += isIncome ? amount : -amount;

      if (String(t.date || '').startsWith(monthPrefix)) {
        if (isIncome) monthIncome += amount;
        else {
          monthExpense += amount;
          const cat = t.category || 'Outros';
          categoryTotals[cat] = (categoryTotals[cat] || 0) + amount;
        }
      }
    });

    const topCategories = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([cat, val]) => `${cat}: R$ ${val.toFixed(2)}`)
      .join(', ');

    const budgets = [];
    budgetSnap.forEach((doc) => {
      const b = doc.data();
      if (!b.month || b.month === monthPrefix) {
        budgets.push(`${b.category || 'Geral'}: limite R$ ${Number(b.limit || 0).toFixed(2)}`);
      }
    });

    const goals = [];
    goalSnap.forEach((doc) => {
      const g = doc.data();
      goals.push(`${g.title}: R$ ${Number(g.currentAmount || 0).toFixed(2)} / R$ ${Number(g.targetAmount || 0).toFixed(2)}`);
    });

    return [
      `Mês de referência: ${monthPrefix}`,
      `Saldo total acumulado: R$ ${totalBalance.toFixed(2)}`,
      `Receitas do mês: R$ ${monthIncome.toFixed(2)}`,
      `Despesas do mês: R$ ${monthExpense.toFixed(2)}`,
      `Saldo disponível no mês: R$ ${(monthIncome - monthExpense).toFixed(2)}`,
      `Maiores categorias de despesa no mês: ${topCategories || 'nenhuma registrada'}`,
      `Orçamentos configurados: ${budgets.join(' | ') || 'nenhum'}`,
      `Metas financeiras: ${goals.join(' | ') || 'nenhuma'}`
    ].join('\n');
  } catch {
    return 'Não foi possível resumir os registros financeiros no momento.';
  }
}

export default async function handler(req, res) {
  const path = getPathname(req);
  const method = (req.method || 'GET').toUpperCase();

  try {
    // 1. Health Check (Público, sem dados sensíveis)
    if (path === '/api/health' && method === 'GET') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'DS Finance API',
        version: '4.0.0',
        firebaseAdminConfigured: isFirebaseAdminConfigured(),
        timestamp: new Date().toISOString()
      });
    }

    // 2. Perfil autenticado
    if (path === '/api/auth/me' && method === 'GET') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      return sendJson(res, 200, {
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: user.role,
        isAdmin: user.isAdmin,
        plan: user.plan,
        subscriptionStatus: user.subscriptionStatus
      });
    }

    // 3. DS AI Chat
    if (path === '/api/ai/chat' && method === 'POST') {
      const user = await authenticateRequest(req, res);
      if (!user) return;

      const body = await readJsonBody(req);
      const message = sanitizeText(body.message, 4000);
      const history = Array.isArray(body.history) ? body.history.slice(-12) : [];

      if (!message) {
        return sendJson(res, 400, { error: 'Digite uma mensagem para o DS AI.' });
      }

      // Verifica limite mensal do plano Free
      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const usageRef = user.db.collection('users').doc(user.uid).collection('usage').doc(monthKey);
      const usageSnap = await usageRef.get();
      const aiCount = usageSnap.exists ? Number(usageSnap.data()?.aiMessages || 0) : 0;
      const limit = PLANS[user.plan]?.aiMonthlyLimit ?? PLANS.free.aiMonthlyLimit;

      if (!user.isAdmin && aiCount >= limit) {
        return sendJson(res, 403, {
          error: `Você atingiu o limite mensal de ${limit} mensagens do plano Free. Faça upgrade para o DS Finance Pro.`,
          code: 'PRO_REQUIRED'
        });
      }

      const aiConfig = await loadAiConfig(user.db);
      const financialContext = await buildUserFinancialContext(user.db, user.uid);

      const systemPrompt = [
        'Você é o DS AI, assistente financeiro oficial da plataforma DS Finance.',
        'Responda sempre em português do Brasil, de forma clara, objetiva, prática e elegante.',
        'Use formatação Markdown limpa (listas, negrito para valores em R$) e nunca invente dados que não estão no contexto.',
        'Dados financeiros autorizados do usuário atual:',
        financialContext
      ].join('\n\n');

      const messages = [
        ...history.map((h) => ({
          role: h.role === 'assistant' ? 'assistant' : 'user',
          content: sanitizeText(h.content, 2000)
        })),
        { role: 'user', content: message }
      ];

      const aiReply = await callConfiguredAi(aiConfig, messages, systemPrompt);
      await usageRef.set({ aiMessages: aiCount + 1, updatedAt: new Date().toISOString() }, { merge: true });

      return sendJson(res, 200, {
        reply: aiReply.content,
        modelName: aiReply.modelName,
        usage: { used: aiCount + 1, limit: user.plan === 'pro' ? 'Ilimitado/Ampliado' : limit }
      });
    }

    // 4. DS Shopping - Pesquisa Mercado Livre (Pro)
    if (path === '/api/shopping/search' && method === 'GET') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      if (!requireProPlan(user, res)) return;

      const params = getQueryParams(req);
      const query = sanitizeText(params.get('q') || '', 120);
      if (!query) {
        return sendJson(res, 400, { error: 'Informe um termo de pesquisa.' });
      }

      const mlConfig = await loadMercadoLivreConfig(user.db);
      const items = await searchMercadoLivreProducts(query, mlConfig, 16);

      return sendJson(res, 200, { query, items });
    }

    // 5. DS Shopping - Compra Inteligente (Pro)
    if (path === '/api/shopping/smart-purchase' && method === 'POST') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      if (!requireProPlan(user, res)) return;

      const body = await readJsonBody(req);
      const productPrice = Number(body.price);
      const query = sanitizeText(body.query || body.title || '', 120);

      if (!Number.isFinite(productPrice) || productPrice <= 0) {
        return sendJson(res, 400, { error: 'Preço do produto inválido.' });
      }

      const now = new Date();
      const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const [txSnap, budgetSnap] = await Promise.all([
        user.db.collection('transactions').where('userId', '==', user.uid).get(),
        user.db.collection('budgets').where('userId', '==', user.uid).get()
      ]);

      let availableBalance = 0;
      let monthlySpent = 0;
      txSnap.forEach((doc) => {
        const t = doc.data();
        const amt = Number(t.amount) || 0;
        if (t.type === 'income') availableBalance += amt;
        else {
          availableBalance -= amt;
          if (String(t.date || '').startsWith(monthPrefix)) {
            monthlySpent += amt;
          }
        }
      });

      let monthlyBudgetLimit = 0;
      budgetSnap.forEach((doc) => {
        const b = doc.data();
        if (!b.month || b.month === monthPrefix) {
          monthlyBudgetLimit += Number(b.limit) || 0;
        }
      });

      let alternatives = [];
      if (query) {
        try {
          const mlConfig = await loadMercadoLivreConfig(user.db);
          alternatives = await searchMercadoLivreProducts(query, mlConfig, 10);
        } catch {
          alternatives = [];
        }
      }

      const analysis = calculateSmartPurchaseImpact({
        productPrice,
        availableBalance,
        monthlyBudgetLimit,
        monthlySpent,
        alternatives
      });

      return sendJson(res, 200, analysis);
    }

    // 6. Assinaturas, Planos e Webhook Cakto
    if (path === '/api/subscriptions/status' && method === 'GET') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      const [snap, paymentConfig] = await Promise.all([
        user.db.collection('subscriptions').doc(user.uid).get(),
        loadPaymentConfig(user.db)
      ]);
      return sendJson(res, 200, {
        plan: user.plan,
        subscriptionStatus: user.subscriptionStatus,
        checkoutUrl: paymentConfig.checkoutUrl || CAKTO_DEFAULT_CHECKOUT_URL,
        plans: PLANS,
        subscription: snap.exists ? snap.data() : { plan: user.plan, status: user.subscriptionStatus }
      });
    }

    if (path === '/api/subscriptions/checkout' && method === 'POST') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      const paymentConfig = await loadPaymentConfig(user.db);
      const session = await createProCheckoutSession(user, paymentConfig);
      return sendJson(res, 200, session);
    }

    if (path === '/api/subscriptions/activate-demo' && method === 'POST') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      const paymentConfig = await loadPaymentConfig(user.db);
      if (paymentConfig.webhookSecret || paymentConfig.secretKey) {
        return sendJson(res, 400, {
          error: 'Gateway de pagamento Cakto ativo. Utilize o checkout oficial para assinar o Pro.'
        });
      }
      await updateUserSubscription(user.db, {
        userId: user.uid,
        plan: 'pro',
        status: 'active',
        provider: 'demo_sandbox',
        externalId: `demo_${user.uid}`
      });
      return sendJson(res, 200, { ok: true, plan: 'pro', status: 'active' });
    }

    if (path === '/api/subscriptions/cancel' && method === 'POST') {
      const user = await authenticateRequest(req, res);
      if (!user) return;
      await updateUserSubscription(user.db, {
        userId: user.uid,
        plan: 'free',
        status: 'canceled',
        provider: 'user_request'
      });
      return sendJson(res, 200, { ok: true, plan: 'free', status: 'canceled' });
    }

    if ((path === '/api/payments/webhook' || path === '/api/subscriptions/webhook') && method === 'POST') {
      const rawChunks = [];
      for await (const chunk of req) rawChunks.push(chunk);
      const rawBody = Buffer.concat(rawChunks).toString('utf8');

      const { db, error } = (await import('./_lib/firebaseAdmin.js')).getFirebaseAdmin();
      if (error || !db) {
        return sendJson(res, 503, { error: 'Banco indisponível para processar webhook.' });
      }

      const paymentConfig = await loadPaymentConfig(db);
      const timestamp = req.headers['x-cakto-timestamp'] || '';
      const signature = req.headers['x-cakto-signature'] || '';

      if (!verifyCaktoWebhookSignature(rawBody, timestamp, signature, paymentConfig.webhookSecret)) {
        return sendJson(res, 401, { error: 'Assinatura do webhook Cakto inválida.' });
      }

      let payload = {};
      try {
        payload = JSON.parse(rawBody || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Payload JSON inválido.' });
      }

      const parsed = parseCaktoWebhookPayload(payload);
      const userId = await resolveUserIdFromWebhook(db, parsed);

      const approvedEvents = new Set([
        'purchase_approved',
        'subscription_approved',
        'subscription_renewed',
        'subscription_activated',
        'pix_paid'
      ]);
      const revokedEvents = new Set([
        'refund',
        'refunded',
        'chargeback',
        'subscription_canceled',
        'subscription_cancelled',
        'subscription_expired'
      ]);

      const isApproved = approvedEvents.has(parsed.event);
      const isRevoked = revokedEvents.has(parsed.event);

      if (userId && (isApproved || isRevoked)) {
        const revokedStatus =
          parsed.event === 'refund' || parsed.event === 'refunded'
            ? 'refunded'
            : parsed.event === 'chargeback'
              ? 'chargeback'
              : 'canceled';

        await updateUserSubscription(db, {
          userId,
          plan: isApproved ? 'pro' : 'free',
          status: isApproved ? 'active' : revokedStatus,
          provider: 'cakto',
          externalId: parsed.subscription.id,
          startDate: parsed.subscription.startDate,
          nextBillingDate: parsed.subscription.nextBillingDate,
          amount: parsed.subscription.amount,
          customer: parsed.customer
        });
      }

      return sendJson(res, 200, {
        received: true,
        event: parsed.event,
        processed: Boolean(userId && (isApproved || isRevoked))
      });
    }

    // 7. Painel Administrativo (Protegido por requireAdmin)
    if (path === '/api/admin/overview' && method === 'GET') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;

      const [usersSnap, subsSnap, aiCfg, mlCfg, payCfg] = await Promise.all([
        adminUser.db.collection('users').limit(100).get(),
        adminUser.db.collection('subscriptions').limit(100).get(),
        loadAiConfig(adminUser.db),
        loadMercadoLivreConfig(adminUser.db),
        loadPaymentConfig(adminUser.db)
      ]);

      const users = [];
      usersSnap.forEach((d) => {
        const u = d.data();
        users.push({
          uid: d.id,
          name: u.name || '',
          email: u.email || '',
          role: u.role || 'user',
          plan: u.plan || 'free',
          subscriptionStatus: u.subscriptionStatus || 'active',
          createdAt: u.createdAt || null
        });
      });

      const subscriptions = [];
      subsSnap.forEach((d) => subscriptions.push(d.data()));

      return sendJson(res, 200, {
        users,
        subscriptions,
        plans: PLANS,
        services: {
          firebaseAdmin: isFirebaseAdminConfigured(),
          aiConfigured: Boolean(aiCfg.endpoint && aiCfg.apiKey && aiCfg.modelId),
          mercadoLivreConfigured: Boolean(mlCfg.clientId && mlCfg.clientSecret),
          paymentConfigured: Boolean(payCfg.webhookSecret || payCfg.checkoutUrl)
        }
      });
    }

    if (path === '/api/admin/users/role' && method === 'POST') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;

      const body = await readJsonBody(req);
      const targetUid = sanitizeText(body.uid, 128);
      const plan = body.plan === 'pro' ? 'pro' : 'free';
      const role = body.role === 'admin' ? 'admin' : 'user';

      if (!targetUid) {
        return sendJson(res, 400, { error: 'UID do usuário é obrigatório.' });
      }

      await adminUser.db.collection('users').doc(targetUid).set(
        {
          role,
          plan,
          subscriptionStatus: 'active',
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
      await updateUserSubscription(adminUser.db, {
        userId: targetUid,
        plan,
        status: 'active',
        provider: 'admin_panel'
      });

      return sendJson(res, 200, { ok: true });
    }

    if (path === '/api/admin/ai-config' && method === 'GET') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const cfg = await loadAiConfig(adminUser.db);
      return sendJson(res, 200, sanitizeAiConfigForClient(cfg));
    }

    if (path === '/api/admin/ai-config' && method === 'POST') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const body = await readJsonBody(req);

      if (!body.modelName || !body.provider || !body.endpoint || !body.modelId) {
        return sendJson(res, 400, {
          error: 'Preencha Nome do modelo, Provedor, Endpoint da API e Identificador do modelo.'
        });
      }

      const saved = await saveAiConfig(adminUser.db, body);
      return sendJson(res, 200, saved);
    }

    if (path === '/api/admin/ai-test' && method === 'POST') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const body = await readJsonBody(req);
      const current = await loadAiConfig(adminUser.db);

      const testConfig = {
        modelName: body.modelName || current.modelName,
        provider: body.provider || current.provider,
        endpoint: body.endpoint || current.endpoint,
        apiKey: body.apiKey && !String(body.apiKey).includes('••••') ? body.apiKey : current.apiKey,
        modelId: body.modelId || current.modelId,
        format: body.format === 'anthropic' ? 'anthropic' : current.format,
        extraParameters: body.extraParameters ?? current.extraParameters
      };

      const start = Date.now();
      const result = await callConfiguredAi(
        testConfig,
        [{ role: 'user', content: 'Responda apenas: Conexão DS AI ativa.' }],
        'Teste de conectividade rápido.',
        15000
      );

      return sendJson(res, 200, {
        ok: true,
        latencyMs: Date.now() - start,
        reply: result.content,
        modelId: result.modelId,
        format: result.format
      });
    }

    if (path === '/api/admin/integrations' && method === 'GET') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const [mlCfg, payCfg] = await Promise.all([
        loadMercadoLivreConfig(adminUser.db),
        loadPaymentConfig(adminUser.db)
      ]);

      return sendJson(res, 200, {
        mercadoLivre: {
          clientId: mlCfg.clientId || '',
          hasClientSecret: Boolean(mlCfg.clientSecret),
          maskedClientSecret: mlCfg.clientSecret ? maskSecret(mlCfg.clientSecret) : ''
        },
        payment: {
          provider: payCfg.provider || 'cakto',
          checkoutUrl: payCfg.checkoutUrl || CAKTO_DEFAULT_CHECKOUT_URL,
          appBaseUrl: payCfg.appBaseUrl || '',
          hasSecretKey: Boolean(payCfg.secretKey),
          maskedSecretKey: payCfg.secretKey ? maskSecret(payCfg.secretKey) : '',
          hasWebhookSecret: Boolean(payCfg.webhookSecret),
          maskedWebhookSecret: payCfg.webhookSecret ? maskSecret(payCfg.webhookSecret) : ''
        }
      });
    }

    if (path === '/api/admin/integrations/mercadolivre' && method === 'POST') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const body = await readJsonBody(req);
      const saved = await saveMercadoLivreConfig(adminUser.db, body);
      return sendJson(res, 200, saved);
    }

    if (path === '/api/admin/integrations/payment' && method === 'POST') {
      const adminUser = await requireAdmin(req, res);
      if (!adminUser) return;
      const body = await readJsonBody(req);
      const saved = await savePaymentConfig(adminUser.db, body);
      return sendJson(res, 200, saved);
    }

    return sendJson(res, 404, { error: 'Rota da API não encontrada.' });
  } catch (err) {
    const status = err.statusCode || 500;
    return sendJson(res, status, {
      error: err.message || 'Erro interno no servidor.'
    });
  }
}
