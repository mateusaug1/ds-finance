import {
  EXPENSE_CATEGORIES,
  removeBudget,
  removeGoal,
  saveBudget,
  saveGoal
} from '../services/firestore.js';
import { escapeHtml, formatBRL, formatDateBR } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import {
  modalBudgetWarning,
  modalConfirmDelete,
  modalGoalAchieved,
  modalUpgradePro,
  openCustomModal,
  showToast
} from '../utils/modals.js';

export function renderPlanningPage(container, state, actions) {
  const { budgets, goals, transactions, selectedMonth, hideValues, userProfile } = state;
  const isPro = userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active');

  const monthExpenses = transactions.filter(
    (t) => t.type === 'expense' && String(t.date || '').startsWith(selectedMonth)
  );
  const monthIncome = transactions
    .filter((t) => t.type === 'income' && String(t.date || '').startsWith(selectedMonth))
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalMonthExpense = monthExpenses.reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const recurringSubs = transactions.filter(
    (t) => t.type === 'expense' && (t.category === 'Assinaturas' || t.recurrence === 'mensal')
  );
  const recurringMonthlyCost = recurringSubs.reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const projectedBalance = monthIncome - Math.max(totalMonthExpense, recurringMonthlyCost);

  container.innerHTML = `
    <div class="kpi-grid-3">
      <div class="card kpi-card">
        <div class="kpi-label"><span>Previsão de saldo do mês</span><i data-lucide="calendar-check"></i></div>
        <div class="kpi-value">${formatBRL(projectedBalance, hideValues)}</div>
        <span class="card-subtitle">Considerando receitas e compromissos do mês</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Assinaturas e recorrentes</span><i data-lucide="repeat"></i></div>
        <div class="kpi-value">${formatBRL(recurringMonthlyCost, hideValues)}</div>
        <span class="card-subtitle">${recurringSubs.length} itens recorrentes identificados</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Capacidade de economia</span><i data-lucide="sparkles"></i></div>
        <div class="kpi-value" style="color:var(--accent-primary);">${formatBRL(Math.max(0, monthIncome - totalMonthExpense), hideValues)}</div>
        <span class="card-subtitle">Sugestão automática para suas metas</span>
      </div>
    </div>

    <div class="dashboard-bottom-grid" style="margin-bottom:20px;">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Orçamento Mensal e Limites de Gastos</h3>
            <p class="card-subtitle">Alertas automáticos ao atingir 80% do limite</p>
          </div>
          <button type="button" class="btn btn-primary" id="plan-new-budget">
            <i data-lucide="plus"></i>
            <span>Novo Limite</span>
          </button>
        </div>

        ${budgets.length === 0 ? `
          <div class="empty-state">
            <i data-lucide="sliders"></i>
            <p>Defina limites de gastos por categoria para receber alertas preventivos.</p>
          </div>
        ` : budgets.map((b) => {
          const spent = b.category === 'Geral'
            ? totalMonthExpense
            : monthExpenses.filter((t) => t.category === b.category).reduce((s, t) => s + (Number(t.amount) || 0), 0);
          const limit = Number(b.limit) || 1;
          const pct = Math.min(100, (spent / limit) * 100);
          const barClass = pct >= 100 ? 'danger' : pct >= (b.alertThreshold || 80) ? 'warning' : '';

          return `
            <div style="padding:12px 0;border-bottom:1px solid var(--border-subtle);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <div>
                  <strong>${escapeHtml(b.category)}</strong>
                  <span class="card-subtitle" style="margin-left:8px;">${formatBRL(spent, hideValues)} / ${formatBRL(limit, hideValues)}</span>
                </div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="badge ${pct >= 100 ? 'badge-danger' : pct >= 80 ? 'badge-warning' : 'badge-success'}">${pct.toFixed(0)}%</span>
                  <button type="button" class="btn-icon" data-del-budget="${b.id}" title="Excluir limite"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
              <div class="progress-track"><div class="progress-fill ${barClass}" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Metas Financeiras</h3>
            <p class="card-subtitle">${isPro ? 'Metas ilimitadas (Plano Pro)' : `${goals.length}/2 metas utilizadas no Plano Free`}</p>
          </div>
          <button type="button" class="btn btn-primary" id="plan-new-goal">
            <i data-lucide="target"></i>
            <span>Nova Meta</span>
          </button>
        </div>

        ${goals.length === 0 ? `
          <div class="empty-state">
            <i data-lucide="flag"></i>
            <p>Nenhuma meta criada. Defina objetivos de economia.</p>
          </div>
        ` : goals.map((g) => {
          const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
          return `
            <div style="padding:12px 0;border-bottom:1px solid var(--border-subtle);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <div>
                  <strong>${escapeHtml(g.title)}</strong>
                  <div class="card-subtitle">${formatBRL(g.currentAmount, hideValues)} de ${formatBRL(g.targetAmount, hideValues)} ${g.deadline ? `• até ${formatDateBR(g.deadline)}` : ''}</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-secondary" style="padding:6px 10px;font-size:12px;" data-add-goal-val="${g.id}">+ Aportar</button>
                  <button type="button" class="btn-icon" data-del-goal="${g.id}"><i data-lucide="trash-2"></i></button>
                </div>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Controle de Assinaturas e Contas Recorrentes</h3>
          <p class="card-subtitle">Despesas marcadas como Assinaturas ou recorrência mensal</p>
        </div>
      </div>
      ${recurringSubs.length === 0 ? `
        <p class="card-subtitle">Nenhuma assinatura ou conta recorrente cadastrada ainda.</p>
      ` : `
        <div class="table-wrap">
          <table class="ds-table">
            <thead>
              <tr><th>Descrição</th><th>Categoria</th><th>Recorrência</th><th>Valor</th></tr>
            </thead>
            <tbody>
              ${recurringSubs.map((s) => `
                <tr>
                  <td><strong>${escapeHtml(s.description || s.category)}</strong></td>
                  <td>${escapeHtml(s.category)}</td>
                  <td><span class="badge badge-neutral">${escapeHtml(s.recurrence || 'mensal')}</span></td>
                  <td><strong>${formatBRL(s.amount, hideValues)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
    <div class="dashboard-bottom-grid" style="margin-top:20px;">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Alertas Inteligentes</h3>
            <p class="card-subtitle">Análise automática de variações e compromissos</p>
          </div>
          <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}">${isPro ? 'Pro Ativo' : 'PRO'}</span>
        </div>
        ${!isPro ? `
          <div class="empty-state" style="padding:20px;">
            <i data-lucide="bell-ring"></i>
            <p>Desbloqueie alertas inteligentes de aumento de gastos e comprometimento de renda no plano Pro.</p>
            <button type="button" class="btn btn-primary" data-go-plans-plan>Assinar Pro por R$ 9,90/mês</button>
          </div>
        ` : (() => {
          const alerts = [];
          if (monthIncome > 0 && recurringMonthlyCost / monthIncome > 0.3) {
            alerts.push(`Suas assinaturas e contas recorrentes comprometem ${((recurringMonthlyCost / monthIncome) * 100).toFixed(0)}% da sua renda mensal.`);
          }
          if (totalMonthExpense > monthIncome && monthIncome > 0) {
            alerts.push('Suas despesas deste mês já ultrapassaram suas receitas.');
          }
          if (alerts.length === 0) {
            alerts.push('Nenhum alerta crítico identificado neste mês. Seu fluxo está equilibrado.');
          }
          return alerts.map((msg) => `
            <div style="display:flex;align-items:flex-start;gap:10px;padding:10px 0;border-bottom:1px solid var(--border-subtle);font-size:13.5px;">
              <i data-lucide="sparkles" style="width:17px;height:17px;color:var(--accent-primary);flex-shrink:0;"></i>
              <span>${escapeHtml(msg)}</span>
            </div>
          `).join('');
        })()}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Simulador de Economia</h3>
            <p class="card-subtitle">Projeção com aportes mensais e rendimento</p>
          </div>
          <span class="badge ${isPro ? 'badge-success' : 'badge-neutral'}">${isPro ? 'Pro Ativo' : 'PRO'}</span>
        </div>
        ${!isPro ? `
          <div class="empty-state" style="padding:20px;">
            <i data-lucide="calculator"></i>
            <p>Simule seus aportes mensais com juros compostos no DS Finance Pro.</p>
            <button type="button" class="btn btn-primary" data-go-plans-plan>Ver Plano Pro</button>
          </div>
        ` : `
          <form id="sim-form" class="form-grid">
            <div class="form-grid-2">
              <div class="form-group">
                <label class="form-label">Aporte mensal (R$)</label>
                <input type="number" name="monthly" class="form-control" value="500" min="10" step="10" required />
              </div>
              <div class="form-group">
                <label class="form-label">Meses</label>
                <input type="number" name="months" class="form-control" value="12" min="1" max="360" required />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Rendimento mensal estimado (%)</label>
              <input type="number" name="rate" class="form-control" value="0.8" min="0" max="10" step="0.1" required />
            </div>
            <button type="submit" class="btn btn-secondary">Calcular projeção</button>
            <div id="sim-result" class="badge badge-success" style="padding:10px 12px;border-radius:10px;display:none;"></div>
          </form>
        `}
      </div>
    </div>
  `;

  hydrateIcons(container);

  container.querySelectorAll('[data-go-plans-plan]').forEach((b) => {
    b.addEventListener('click', () => actions.navigate('plans'));
  });

  const simForm = container.querySelector('#sim-form');
  if (simForm) {
    simForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(simForm);
      const pmt = Number(fd.get('monthly')) || 0;
      const n = Number(fd.get('months')) || 1;
      const r = (Number(fd.get('rate')) || 0) / 100;
      let total = 0;
      for (let i = 0; i < n; i++) {
        total = (total + pmt) * (1 + r);
      }
      const resEl = container.querySelector('#sim-result');
      resEl.style.display = 'inline-flex';
      resEl.textContent = `Total projetado em ${n} meses: ${formatBRL(total, hideValues)}`;
    });
  }

  // Checar se algum orçamento ultrapassou 80% e disparar alerta discreto uma vez por sessão
  for (const b of budgets) {
    const spent = b.category === 'Geral'
      ? totalMonthExpense
      : monthExpenses.filter((t) => t.category === b.category).reduce((s, t) => s + (Number(t.amount) || 0), 0);
    const pct = (spent / (Number(b.limit) || 1)) * 100;
    const warnKey = `warned_${b.id}_${selectedMonth}`;
    if (pct >= (b.alertThreshold || 80) && !sessionStorage.getItem(warnKey)) {
      sessionStorage.setItem(warnKey, '1');
      modalBudgetWarning(b.category, pct);
      break;
    }
  }

  container.querySelector('#plan-new-budget').addEventListener('click', () => {
    openCustomModal({
      title: 'Novo Limite de Orçamento',
      bodyHtml: `
        <form id="budget-form" class="form-grid">
          <div class="form-group">
            <label class="form-label">Categoria</label>
            <select name="category" class="form-control">
              <option value="Geral">Geral (Todas as despesas)</option>
              ${EXPENSE_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Limite mensal (R$)</label>
              <input type="number" step="0.01" min="1" name="limit" class="form-control" required />
            </div>
            <div class="form-group">
              <label class="form-label">Alertar em (%)</label>
              <input type="number" min="50" max="100" name="alertThreshold" class="form-control" value="80" required />
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" class="btn btn-primary">Salvar limite</button>
          </div>
        </form>
      `,
      onMount(modalEl, close) {
        modalEl.querySelector('#budget-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          await saveBudget(state.user.uid, {
            category: fd.get('category'),
            limit: Number(fd.get('limit')),
            alertThreshold: Number(fd.get('alertThreshold')),
            month: selectedMonth
          });
          close();
          showToast('Orçamento salvo!');
          await actions.refreshData();
        });
      }
    });
  });

  container.querySelector('#plan-new-goal').addEventListener('click', () => {
    if (!isPro && goals.length >= 2) {
      return modalUpgradePro('O plano Free permite até 2 metas financeiras. Faça upgrade para criar metas ilimitadas.', () => actions.navigate('plans'));
    }

    openCustomModal({
      title: 'Nova Meta Financeira',
      bodyHtml: `
        <form id="goal-form" class="form-grid">
          <div class="form-group">
            <label class="form-label">Título da meta</label>
            <input type="text" name="title" class="form-control" required placeholder="Ex.: Reserva de emergência" />
          </div>
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Valor alvo (R$)</label>
              <input type="number" step="0.01" min="1" name="targetAmount" class="form-control" required />
            </div>
            <div class="form-group">
              <label class="form-label">Valor inicial (R$)</label>
              <input type="number" step="0.01" min="0" name="currentAmount" class="form-control" value="0" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Prazo (opcional)</label>
            <input type="date" name="deadline" class="form-control" />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" class="btn btn-primary">Criar meta</button>
          </div>
        </form>
      `,
      onMount(modalEl, close) {
        modalEl.querySelector('#goal-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const targetAmount = Number(fd.get('targetAmount'));
          const currentAmount = Number(fd.get('currentAmount'));
          const title = String(fd.get('title')).trim();
          await saveGoal(state.user.uid, {
            title,
            targetAmount,
            currentAmount,
            deadline: fd.get('deadline')
          });
          close();
          if (currentAmount >= targetAmount) await modalGoalAchieved(title);
          else showToast('Meta criada!');
          await actions.refreshData();
        });
      }
    });
  });

  container.querySelectorAll('[data-add-goal-val]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const goal = goals.find((g) => g.id === btn.dataset.addGoalVal);
      if (!goal) return;
      openCustomModal({
        title: `Aportar em: ${goal.title}`,
        bodyHtml: `
          <form id="aporte-form" class="form-grid">
            <div class="form-group">
              <label class="form-label">Valor do aporte (R$)</label>
              <input type="number" step="0.01" min="0.01" name="value" class="form-control" required />
            </div>
            <div style="display:flex;justify-content:flex-end;gap:10px;">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
              <button type="submit" class="btn btn-primary">Confirmar aporte</button>
            </div>
          </form>
        `,
        onMount(modalEl, close) {
          modalEl.querySelector('#aporte-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const val = Number(new FormData(e.currentTarget).get('value'));
            const nextAmount = (Number(goal.currentAmount) || 0) + val;
            await saveGoal(state.user.uid, { ...goal, currentAmount: nextAmount }, goal.id);
            close();
            if (nextAmount >= goal.targetAmount) await modalGoalAchieved(goal.title);
            else showToast('Aporte registrado!');
            await actions.refreshData();
          });
        }
      });
    });
  });

  container.querySelectorAll('[data-del-budget]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (await modalConfirmDelete('este limite de orçamento')) {
        await removeBudget(btn.dataset.delBudget);
        showToast('Limite removido.');
        await actions.refreshData();
      }
    });
  });

  container.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (await modalConfirmDelete('esta meta financeira')) {
        await removeGoal(btn.dataset.delGoal);
        showToast('Meta removida.');
        await actions.refreshData();
      }
    });
  });
}
