import { apiRequest } from '../services/api.js';
import { hydrateIcons } from '../utils/icons.js';
import {
  modalComparePlans,
  modalConfirmCancellation,
  modalError,
  modalSuccess,
  showToast
} from '../utils/modals.js';

export function renderPlansPage(container, state, actions) {
  const isPro = state.userProfile?.plan === 'pro';

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
      <div>
        <h2 style="margin:0;font-size:22px;">Planos DS Finance</h2>
        <p class="card-subtitle">Plano atual: <strong>${isPro ? 'DS Finance Pro' : 'DS Finance Free'}</strong></p>
      </div>
      <button type="button" class="btn btn-secondary" id="plans-compare-btn">
        <i data-lucide="columns-2"></i>
        <span>Comparar planos</span>
      </button>
    </div>

    <div class="plans-grid">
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
        <p class="card-subtitle">Poder máximo com inteligência artificial e compras inteligentes.</p>

        <ul class="plan-features">
          <li><i data-lucide="check"></i><span>Todos os recursos gratuitos</span></li>
          <li><i data-lucide="check"></i><span>Histórico completo sem limites</span></li>
          <li><i data-lucide="check"></i><span>Metas financeiras ilimitadas</span></li>
          <li><i data-lucide="check"></i><span>Relatórios avançados e exportação PDF e CSV</span></li>
          <li><i data-lucide="check"></i><span>DS AI com limite ampliado</span></li>
          <li><i data-lucide="check"></i><span>DS Shopping e Compra Inteligente (Mercado Livre)</span></li>
          <li><i data-lucide="check"></i><span>Planejamento avançado e alertas inteligentes</span></li>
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
  `;

  hydrateIcons(container);

  async function startCheckout() {
    try {
      const res = await apiRequest('/subscriptions/checkout', { method: 'POST' });
      if (!res.configured) {
        return modalSuccess(
          'Gateway aguardando configuração',
          'O administrador ainda está finalizando a chave do gateway de pagamento no painel administrativo. A validação de assinatura é feita exclusivamente via webhook no backend.'
        );
      }
      if (res.checkoutUrl) {
        window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer');
        showToast('Redirecionando para o pagamento seguro...');
      }
    } catch (err) {
      modalError('Erro ao iniciar assinatura', err.message);
    }
  }

  container.querySelector('#plans-compare-btn').addEventListener('click', () => {
    modalComparePlans(startCheckout);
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
