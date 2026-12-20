import { apiRequest } from '../services/api.js';
import { escapeHtml } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalConfirmAdminChange, modalError, modalSuccess, showToast } from '../utils/modals.js';

export async function renderAdminPage(container, state) {
  if (!state.userProfile?.isAdmin && state.userProfile?.role !== 'admin') {
    container.innerHTML = `
      <div class="card" style="max-width:520px;">
        <div style="display:flex;align-items:center;gap:10px;color:var(--color-danger);margin-bottom:8px;">
          <i data-lucide="shield-alert"></i>
          <h3 style="margin:0;">Acesso Restrito</h3>
        </div>
        <p class="card-subtitle">Esta área é exclusiva para administradores autorizados pelo backend.</p>
      </div>
    `;
    hydrateIcons(container);
    return;
  }

  container.innerHTML = `<div class="card skeleton" style="height:320px;"></div>`;

  let overview;
  let aiConfig;
  let integrations;
  try {
    [overview, aiConfig, integrations] = await Promise.all([
      apiRequest('/admin/overview'),
      apiRequest('/admin/ai-config'),
      apiRequest('/admin/integrations')
    ]);
  } catch (err) {
    container.innerHTML = `<div class="card"><strong>Erro ao carregar painel administrativo:</strong> ${escapeHtml(err.message)}</div>`;
    return;
  }

  container.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:20px;">
      <div class="card kpi-card">
        <div class="kpi-label"><span>Firebase Admin</span><i data-lucide="database"></i></div>
        <span class="badge ${overview.services.firebaseAdmin ? 'badge-success' : 'badge-danger'}">${overview.services.firebaseAdmin ? 'Ativo' : 'Pendente'}</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>DS AI</span><i data-lucide="bot"></i></div>
        <span class="badge ${overview.services.aiConfigured ? 'badge-success' : 'badge-warning'}">${overview.services.aiConfigured ? 'Configurada' : 'Não configurada'}</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Mercado Livre</span><i data-lucide="shopping-bag"></i></div>
        <span class="badge ${overview.services.mercadoLivreConfigured ? 'badge-success' : 'badge-warning'}">${overview.services.mercadoLivreConfigured ? 'Credenciais OK' : 'Modo público'}</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Gateway Pagamento</span><i data-lucide="credit-card"></i></div>
        <span class="badge ${overview.services.paymentConfigured ? 'badge-success' : 'badge-warning'}">${overview.services.paymentConfigured ? 'Configurado' : 'Pendente'}</span>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Configurações de IA (DS AI)</h3>
          <p class="card-subtitle">Configure qualquer provedor compatível com OpenAI (/chat/completions) ou Anthropic (/messages) sem expor chaves no frontend.</p>
        </div>
      </div>
      <form id="admin-ai-form" class="form-grid">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">1. Nome do modelo</label>
            <input type="text" name="modelName" class="form-control" required value="${escapeHtml(aiConfig.modelName || 'Meu modelo IA')}" />
          </div>
          <div class="form-group">
            <label class="form-label">2. Provedor</label>
            <input type="text" name="provider" class="form-control" required value="${escapeHtml(aiConfig.provider || 'Personalizado')}" placeholder="Ex.: OpenAI, Anthropic, Groq, OpenRouter..." />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">3. Endpoint da API</label>
            <input type="url" name="endpoint" class="form-control" required value="${escapeHtml(aiConfig.endpoint || '')}" placeholder="https://api.openai.com/v1/chat/completions" />
          </div>
          <div class="form-group">
            <label class="form-label">4. API Key (campo protegido)</label>
            <input type="password" name="apiKey" class="form-control" value="${escapeHtml(aiConfig.maskedApiKey || '')}" placeholder="Cole a chave para atualizar" autocomplete="new-password" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">5. Identificador do modelo</label>
            <input type="text" name="modelId" class="form-control" required value="${escapeHtml(aiConfig.modelId || '')}" placeholder="Ex.: gpt-4o-mini, claude-3-5-sonnet-20241022" />
          </div>
          <div class="form-group">
            <label class="form-label">6. Formato da API</label>
            <select name="format" class="form-control">
              <option value="openai" ${aiConfig.format === 'openai' ? 'selected' : ''}>Compatível com OpenAI (/chat/completions)</option>
              <option value="anthropic" ${aiConfig.format === 'anthropic' ? 'selected' : ''}>Compatível com Anthropic (/messages)</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">7. Parâmetros extras (JSON, opcional)</label>
          <textarea name="extraParameters" class="form-control" placeholder='{"temperature": 0.4, "max_tokens": 1024}'>${escapeHtml(JSON.stringify(aiConfig.extraParameters || {}, null, 2))}</textarea>
        </div>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-secondary" id="admin-ai-test-btn">
            <i data-lucide="activity"></i>
            <span>Testar Conexão</span>
          </button>
          <button type="submit" class="btn btn-primary">
            <i data-lucide="save"></i>
            <span>Salvar Configurações de IA</span>
          </button>
        </div>
      </form>
    </div>

    <div class="dashboard-bottom-grid" style="margin-bottom:20px;">
      <div class="card">
        <div class="card-header"><h3 class="card-title">Integração Mercado Livre</h3></div>
        <form id="admin-ml-form" class="form-grid">
          <div class="form-group">
            <label class="form-label">Client ID</label>
            <input type="text" name="clientId" class="form-control" value="${escapeHtml(integrations.mercadoLivre.clientId)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Client Secret</label>
            <input type="password" name="clientSecret" class="form-control" value="${escapeHtml(integrations.mercadoLivre.maskedClientSecret)}" autocomplete="new-password" />
          </div>
          <button type="submit" class="btn btn-primary">Salvar Mercado Livre</button>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Gateway de Pagamentos (Pro R$ 9,90/mês)</h3></div>
        <form id="admin-pay-form" class="form-grid">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Provedor</label>
              <select name="provider" class="form-control">
                <option value="cakto" ${integrations.payment.provider === 'cakto' || !integrations.payment.provider ? 'selected' : ''}>Cakto</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Link de Checkout Cakto</label>
              <input type="url" name="checkoutUrl" class="form-control" value="${escapeHtml(integrations.payment.checkoutUrl || 'https://pay.cakto.com.br/37i95ke_1511305')}" placeholder="https://pay.cakto.com.br/..." />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">URL Base da Aplicação</label>
            <input type="url" name="appBaseUrl" class="form-control" value="${escapeHtml(integrations.payment.appBaseUrl)}" placeholder="https://seu-app.vercel.app" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Secret Key / Access Token (Opcional)</label>
              <input type="password" name="secretKey" class="form-control" value="${escapeHtml(integrations.payment.maskedSecretKey)}" autocomplete="new-password" />
            </div>
            <div class="form-group">
              <label class="form-label">Webhook Secret (Cakto)</label>
              <input type="password" name="webhookSecret" class="form-control" value="${escapeHtml(integrations.payment.maskedWebhookSecret)}" autocomplete="new-password" />
            </div>
          </div>
          <button type="submit" class="btn btn-primary">Salvar Pagamentos</button>
        </form>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Usuários e Assinaturas (${overview.users.length})</h3>
          <p class="card-subtitle">Gerencie papéis e planos validados no servidor</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="ds-table">
          <thead>
            <tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Plano</th><th>Ação</th></tr>
          </thead>
          <tbody>
            ${overview.users.map((u) => `
              <tr>
                <td><strong>${escapeHtml(u.name || 'Sem nome')}</strong></td>
                <td>${escapeHtml(u.email)}</td>
                <td><span class="badge ${u.role === 'admin' ? 'badge-success' : 'badge-neutral'}">${escapeHtml(u.role)}</span></td>
                <td><span class="badge ${u.plan === 'pro' ? 'badge-success' : 'badge-neutral'}">${escapeHtml(u.plan.toUpperCase())}</span></td>
                <td>
                  <button type="button" class="btn btn-secondary" style="padding:5px 10px;font-size:12px;" data-toggle-pro="${u.uid}" data-cur-plan="${u.plan}" data-cur-role="${u.role}">
                    Alternar para ${u.plan === 'pro' ? 'Free' : 'Pro'}
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  hydrateIcons(container);

  function readAiForm() {
    const fd = new FormData(container.querySelector('#admin-ai-form'));
    return {
      modelName: fd.get('modelName'),
      provider: fd.get('provider'),
      endpoint: fd.get('endpoint'),
      apiKey: fd.get('apiKey'),
      modelId: fd.get('modelId'),
      format: fd.get('format'),
      extraParameters: fd.get('extraParameters')
    };
  }

  container.querySelector('#admin-ai-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!(await modalConfirmAdminChange('Salvar as novas configurações do provedor de IA?'))) return;
    try {
      await apiRequest('/admin/ai-config', { method: 'POST', body: JSON.stringify(readAiForm()) });
      showToast('Configurações de IA salvas com segurança!');
    } catch (err) {
      modalError('Erro ao salvar IA', err.message);
    }
  });

  container.querySelector('#admin-ai-test-btn').addEventListener('click', async () => {
    const btn = container.querySelector('#admin-ai-test-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/admin/ai-test', { method: 'POST', body: JSON.stringify(readAiForm()) });
      await modalSuccess('Conexão bem-sucedida', `Modelo ${res.modelId} (${res.format}) respondeu em ${res.latencyMs}ms: "${res.reply}"`);
    } catch (err) {
      modalError('Falha no teste de conexão', err.message);
    } finally {
      btn.disabled = false;
    }
  });

  container.querySelector('#admin-ml-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!(await modalConfirmAdminChange('Atualizar credenciais do Mercado Livre?'))) return;
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest('/admin/integrations/mercadolivre', {
        method: 'POST',
        body: JSON.stringify({ clientId: fd.get('clientId'), clientSecret: fd.get('clientSecret') })
      });
      showToast('Credenciais do Mercado Livre salvas!');
    } catch (err) {
      modalError('Erro', err.message);
    }
  });

  container.querySelector('#admin-pay-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!(await modalConfirmAdminChange('Atualizar configurações do gateway de pagamentos?'))) return;
    const fd = new FormData(e.currentTarget);
    try {
      await apiRequest('/admin/integrations/payment', {
        method: 'POST',
        body: JSON.stringify({
          provider: fd.get('provider'),
          checkoutUrl: fd.get('checkoutUrl'),
          appBaseUrl: fd.get('appBaseUrl'),
          secretKey: fd.get('secretKey'),
          webhookSecret: fd.get('webhookSecret')
        })
      });
      showToast('Configurações de pagamento salvas!');
    } catch (err) {
      modalError('Erro', err.message);
    }
  });

  container.querySelectorAll('[data-toggle-pro]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextPlan = btn.dataset.curPlan === 'pro' ? 'free' : 'pro';
      if (!(await modalConfirmAdminChange(`Alterar plano do usuário para ${nextPlan.toUpperCase()}?`))) return;
      try {
        await apiRequest('/admin/users/role', {
          method: 'POST',
          body: JSON.stringify({
            uid: btn.dataset.togglePro,
            plan: nextPlan,
            role: btn.dataset.curRole
          })
        });
        showToast('Plano atualizado!');
        renderAdminPage(container, state);
      } catch (err) {
        modalError('Erro', err.message);
      }
    });
  });
}
