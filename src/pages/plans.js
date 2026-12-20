import { doc, getDoc } from 'firebase/firestore';
import { apiRequest } from '../services/api.js';
import { db } from '../services/firebase.js';
import { hydrateIcons } from '../utils/icons.js';
import {
  modalComparePlans,
  modalConfirmCancellation,
  modalError,
  showToast
} from '../utils/modals.js';

const CAKTO_CHECKOUT_URL =
  import.meta.env.VITE_PAYMENT_CHECKOUT_URL || 'https://pay.cakto.com.br/37i95ke_1511305';

function formatStatusLabel(status, isProActive) {
  if (isProActive) return 'Ativo';
  switch (String(status || '').toLowerCase()) {
    case 'canceled':
    case 'cancelled':
      return 'Cancelado (Inativo)';
    case 'refunded':
      return 'Reembolsado (Inativo)';
    case 'chargeback':
      return 'Estornado (Inativo)';
    default:
      return 'Inativo';
  }
}

export function renderPlansPage(container, state, actions) {
  const isAdmin = state.userProfile?.isAdmin || state.userProfile?.role === 'admin';
  const currentStatus = state.userProfile?.subscriptionStatus || 'inactive';
  const isPro = isAdmin || (state.userProfile?.plan === 'pro' && currentStatus === 'active');

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
      <div>
        <h2 style="margin:0;font-size:22px;">Planos DS Finance</h2>
        <p class="card-subtitle">
          Plano atual: <strong>${isPro ? 'DS Finance Pro' : 'DS Finance Free'}</strong>
          • Status da assinatura:
          <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}" id="plans-status-badge">
            ${formatStatusLabel(currentStatus, isPro)}
          </span>
        </p>
      </div>
      <button type="button" class="btn btn-secondary" id="plans-compare-btn">
        <i data-lucide="columns-2"></i>
        <span>Comparar planos</span>
      </button>
    </div>

    <div class="card" id="subscription-status-card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Status da Assinatura</h3>
          <p class="card-subtitle" id="subscription-status-subtitle">Consultando dados da assinatura no Firestore...</p>
        </div>
        <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}" id="subscription-status-pill">
          ${isPro ? 'Ativo' : 'Inativo'}
        </span>
      </div>
      <div id="subscription-status-details" style="display:flex;flex-wrap:wrap;gap:16px;font-size:13.5px;color:var(--text-secondary);">
        <span><strong>Plano:</strong> ${isPro ? 'DS Finance Pro' : 'DS Finance Free'}</span>
        <span><strong>Status:</strong> ${formatStatusLabel(currentStatus, isPro)}</span>
      </div>
    </div>

    <div class="plans-grid" style="margin-bottom:24px;">
      <div class="card plan-card">
        <span class="badge badge-neutral">Essencial</span>
        <h3 style="margin:12px 0 4px;font-size:20px;">DS Finance Free</h3>
        <div class="plan-price">R$ 0,00 <span style="font-size:14px;font-weight:400;color:var(--text-muted);">/mês</span></div>
        <p class="card-subtitle">Para organizar suas finanças pessoais do dia a dia.</p>

        <ul class="plan-features">
          <li><i data-lucide="check"></i><span>Dashboard financeiro completo</span></li>
          <li><i data-lucide="check"></i><span>Controle de receitas e despesas</span></li>
          <li><i data-lucide="check"></i><span>Categorias e gráficos básicos</span></li>
          <li><i data-lucide="check"></i><span>Planejamento mensal básico</span></li>
          <li><i data-lucide="check"></i><span>Até 2 metas financeiras</span></li>
          <li><i data-lucide="check"></i><span>Histórico de 30 dias</span></li>
        </ul>

        <button type="button" class="btn btn-secondary" style="width:100%;" disabled>
          ${!isPro ? 'Plano ativo atualmente' : 'Plano gratuito'}
        </button>
      </div>

      <div class="card plan-card featured">
        <span class="badge badge-success">Recomendado</span>
        <h3 style="margin:12px 0 4px;font-size:20px;">DS Finance Pro</h3>
        <div class="plan-price" style="color:var(--accent-primary);">R$ 9,90 <span style="font-size:14px;font-weight:400;color:var(--text-muted);">/mês</span></div>
        <p class="card-subtitle">Pagamento seguro via Cakto (Cartão, PIX Automático ou PIX • taxa R$ 0,99).</p>

        <ul class="plan-features">
          <li><i data-lucide="check"></i><span>Todos os recursos gratuitos</span></li>
          <li><i data-lucide="check"></i><span>Histórico completo sem limites</span></li>
          <li><i data-lucide="check"></i><span>Metas financeiras ilimitadas</span></li>
          <li><i data-lucide="check"></i><span>Relatórios avançados e exportação PDF e CSV</span></li>
          <li><i data-lucide="check"></i><span>DS AI com limite ampliado</span></li>
          <li><i data-lucide="check"></i><span>DS Shopping e Compra Inteligente (Mercado Livre)</span></li>
          <li><i data-lucide="check"></i><span>Planejamento avançado, simulador e alertas inteligentes</span></li>
        </ul>

        ${isPro ? `
          <button type="button" class="btn btn-danger" id="cancel-pro-btn" style="width:100%;">
            <i data-lucide="x-circle"></i>
            <span>Cancelar assinatura Pro</span>
          </button>
        ` : `
          <button type="button" class="btn btn-primary" id="subscribe-pro-btn" style="width:100%;">
            <i data-lucide="zap"></i>
            <span>Assinar Pro por R$ 9,90/mês</span>
          </button>
        `}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Central de Recursos Pro</h3>
          <p class="card-subtitle">${isPro ? 'Todos os recursos pagos estão liberados na sua conta.' : 'Funcionalidades Pro bloqueadas. Assine o plano Pro (R$ 9,90/mês) para desbloquear.'}</p>
        </div>
        <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}">${isPro ? 'Pro Ativo' : 'Bloqueado (Inativo)'}</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn btn-secondary" data-pro-nav="reports" ${!isPro ? 'data-pro-locked="true"' : ''}>
          <i data-lucide="${isPro ? 'bar-chart-3' : 'lock'}"></i>
          <span>Relatórios Avançados</span>
        </button>
        <button type="button" class="btn btn-secondary" data-pro-nav="shopping" ${!isPro ? 'data-pro-locked="true"' : ''}>
          <i data-lucide="${isPro ? 'shopping-bag' : 'lock'}"></i>
          <span>DS Shopping (Mercado Livre)</span>
        </button>
        <button type="button" class="btn btn-secondary" data-pro-nav="planning">
          <i data-lucide="calculator"></i>
          <span>Planejamento e Simulador</span>
        </button>
        <button type="button" class="btn btn-secondary" data-pro-nav="ai">
          <i data-lucide="bot"></i>
          <span>DS AI Ampliada</span>
        </button>
      </div>
    </div>
  `;

  hydrateIcons(container);

  function startCheckout() {
    window.open(CAKTO_CHECKOUT_URL, '_blank', 'noopener,noreferrer');
    showToast('Redirecionando para o checkout seguro da Cakto...');
  }

  async function loadFirestoreSubscriptionStatus() {
    const subtitleEl = container.querySelector('#subscription-status-subtitle');
    const pillEl = container.querySelector('#subscription-status-pill');
    const detailsEl = container.querySelector('#subscription-status-details');
    const badgeEl = container.querySelector('#plans-status-badge');

    if (!db || !state.user?.uid) {
      if (subtitleEl) subtitleEl.textContent = 'Status carregado do perfil atual.';
      return;
    }

    try {
      const [userSnap, subSnap] = await Promise.all([
        getDoc(doc(db, 'users', state.user.uid)),
        getDoc(doc(db, 'subscriptions', state.user.uid))
      ]);

      const userData = userSnap.exists() ? userSnap.data() : {};
      const subData = subSnap.exists() ? subSnap.data() : {};

      const resolvedStatus = userData.subscriptionStatus || subData.status || currentStatus;
      const resolvedPlan = userData.plan || subData.plan || state.userProfile?.plan || 'free';
      const active = isAdmin || (resolvedPlan === 'pro' && resolvedStatus === 'active');

      const label = formatStatusLabel(resolvedStatus, active);
      if (pillEl) {
        pillEl.textContent = active ? 'Ativo' : 'Inativo';
        pillEl.className = `badge ${active ? 'badge-success' : 'badge-neutral'}`;
      }
      if (badgeEl) {
        badgeEl.textContent = label;
        badgeEl.className = `badge ${active ? 'badge-success' : 'badge-neutral'}`;
      }
      if (subtitleEl) {
        subtitleEl.textContent = active
          ? 'Sua assinatura DS Finance Pro está ativa e todos os recursos estão liberados.'
          : 'Assinatura inativa. Os recursos exclusivos Pro permanecem bloqueados até a ativação.';
      }

      const parts = [
        `<span><strong>Plano:</strong> ${active ? 'DS Finance Pro' : 'DS Finance Free'}</span>`,
        `<span><strong>Status:</strong> ${label}</span>`
      ];
      if (subData.provider) {
        parts.push(`<span><strong>Provedor:</strong> ${String(subData.provider).toUpperCase()}</span>`);
      }
      if (subData.startDate) {
        parts.push(`<span><strong>Início:</strong> ${new Date(subData.startDate).toLocaleDateString('pt-BR')}</span>`);
      }
      if (subData.nextBillingDate) {
        parts.push(`<span><strong>Próxima cobrança:</strong> ${new Date(subData.nextBillingDate).toLocaleDateString('pt-BR')}</span>`);
      }
      if (detailsEl) detailsEl.innerHTML = parts.join('');
    } catch {
      if (subtitleEl) {
        subtitleEl.textContent = 'Não foi possível consultar o Firestore agora; exibindo status em cache.';
      }
    }
  }

  loadFirestoreSubscriptionStatus();

  container.querySelector('#plans-compare-btn').addEventListener('click', () => {
    modalComparePlans(startCheckout);
  });

  container.querySelectorAll('[data-pro-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.proLocked === 'true') {
        showToast('Recurso exclusivo Pro. Assine via Cakto para desbloquear.');
        startCheckout();
        return;
      }
      actions.navigate(btn.dataset.proNav);
    });
  });

  const subBtn = container.querySelector('#subscribe-pro-btn');
  if (subBtn) subBtn.addEventListener('click', startCheckout);

  const cancelBtn = container.querySelector('#cancel-pro-btn');
  if (cancelBtn) {
    cancelBtn.addEventListener('click', async () => {
      if (!(await modalConfirmCancellation())) return;
      try {
        await apiRequest('/subscriptions/cancel', { method: 'POST' });
        showToast('Assinatura cancelada.');
        await actions.refreshUserProfile();
        actions.navigate('plans');
      } catch (err) {
        modalError('Erro ao cancelar', err.message);
      }
    });
  }
}
