import { apiRequest } from '../services/api.js';
import { hydrateIcons } from '../utils/icons.js';
import {
  modalComparePlans,
  modalConfirmCancellation,
  modalError,
  modalSuccess,
  openCustomModal,
  showToast
} from '../utils/modals.js';

export function renderPlansPage(container, state, actions) {
  const isPro = state.userProfile?.plan === 'pro' || state.userProfile?.role === 'admin';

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
        <p class="card-subtitle">Poder máximo com inteligência artificial e compras inteligentes.</p>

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
          <p class="card-subtitle">${isPro ? 'Todos os recursos pagos estão liberados na sua conta.' : 'Assine o plano Pro (R$ 9,90/mês) para desbloquear estas ferramentas.'}</p>
        </div>
        <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}">${isPro ? 'Pro Ativo' : 'Pago (Pro)'}</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn btn-secondary" data-pro-nav="reports">
          <i data-lucide="bar-chart-3"></i>
          <span>Relatórios Avançados</span>
        </button>
        <button type="button" class="btn btn-secondary" data-pro-nav="shopping">
          <i data-lucide="shopping-bag"></i>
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

  async function startCheckout() {
    try {
      const res = await apiRequest('/subscriptions/checkout', { method: 'POST' });
      if (!res.configured) {
        openCustomModal({
          title: 'Assinatura DS Finance Pro (R$ 9,90/mês)',
          bodyHtml: `
            <div class="form-grid">
              <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.6;margin:0;">
                O gateway de pagamento real (Mercado Pago / Stripe) ainda não possui <code>PAYMENT_SECRET_KEY</code> configurada no servidor.
              </p>
              <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.6;margin:0;">
                Você pode ativar o <strong>Modo Teste / Sandbox</strong> (validado pelo backend no Firestore) para testar todos os recursos pagos agora mesmo.
              </p>
              <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
                <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
                <button type="button" class="btn btn-primary" id="activate-demo-pro-btn">Ativar Pro (Modo Teste)</button>
              </div>
            </div>
          `,
          onMount(modalEl, close) {
            modalEl.querySelector('#activate-demo-pro-btn').addEventListener('click', async () => {
              try {
                await apiRequest('/subscriptions/activate-demo', { method: 'POST' });
                close();
                await actions.refreshUserProfile();
                await modalSuccess('DS Finance Pro Ativado', 'Todos os recursos Pro foram liberados na sua conta via validação do backend.');
                actions.navigate('plans');
              } catch (err) {
                modalError('Erro ao ativar Pro', err.message);
              }
            });
          }
        });
        return;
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

  container.querySelectorAll('[data-pro-nav]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.proNav));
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
