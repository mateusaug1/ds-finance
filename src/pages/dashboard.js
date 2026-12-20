import Chart from 'chart.js/auto';
import { saveTransaction } from '../services/firestore.js';
import { formatBRL, formatDateBR, escapeHtml } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalQuickTransaction, modalTransactionDetails, showToast } from '../utils/modals.js';

let charts = [];

function destroyCharts() {
  charts.forEach((c) => c.destroy());
  charts = [];
}

export function renderDashboardPage(container, state, actions) {
  destroyCharts();

  const { transactions, goals, budgets, hideValues, selectedMonth, periodFilter, userProfile } = state;
  const isPro = userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active');

  // Respeitar histórico de 30 dias no plano Free
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - 30);
  const cutoffIso = cutoffDate.toISOString().slice(0, 10);

  const visibleTx = isPro
    ? transactions
    : transactions.filter((t) => String(t.date || '') >= cutoffIso);

  let totalBalance = 0;
  visibleTx.forEach((t) => {
    const amt = Number(t.amount) || 0;
    totalBalance += t.type === 'income' ? amt : -amt;
  });

  const periodFiltered = visibleTx.filter((t) => {
    if (periodFilter === 'month') {
      return String(t.date || '').startsWith(selectedMonth);
    }
    if (periodFilter === '30d') {
      return String(t.date || '') >= cutoffIso;
    }
    return true;
  });

  let monthIncome = 0;
  let monthExpense = 0;
  const categoryMap = {};

  periodFiltered.forEach((t) => {
    const amt = Number(t.amount) || 0;
    if (t.type === 'income') {
      monthIncome += amt;
    } else {
      monthExpense += amt;
      const cat = t.category || 'Outros';
      categoryMap[cat] = (categoryMap[cat] || 0) + amt;
    }
  });

  const availableBalance = monthIncome - monthExpense;
  const latestTransactions = periodFiltered.slice(0, 6);
  const upcomingBills = visibleTx
    .filter((t) => t.type === 'expense' && (t.status === 'pendente' || t.recurrence === 'mensal'))
    .slice(0, 4);

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;">
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
        <select id="dash-period-filter" class="form-control" style="width:auto;">
          <option value="month" ${periodFilter === 'month' ? 'selected' : ''}>Mês selecionado</option>
          <option value="30d" ${periodFilter === '30d' ? 'selected' : ''}>Últimos 30 dias</option>
          <option value="all" ${periodFilter === 'all' ? 'selected' : ''} ${!isPro ? 'disabled' : ''}>Todo o histórico ${!isPro ? '(Pro)' : ''}</option>
        </select>
        <input type="month" id="dash-month-picker" class="form-control" style="width:auto;" value="${selectedMonth}" />
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn-icon" id="dash-refresh-btn" title="Atualizar dados">
          <i data-lucide="refresh-cw"></i>
        </button>
        <button type="button" class="btn btn-secondary" id="dash-toggle-hide">
          <i data-lucide="${hideValues ? 'eye' : 'eye-off'}"></i>
          <span>${hideValues ? 'Mostrar valores' : 'Ocultar valores'}</span>
        </button>
        <button type="button" class="btn btn-secondary" id="dash-quick-income">
          <i data-lucide="arrow-up-right"></i>
          <span>Nova receita</span>
        </button>
        <button type="button" class="btn btn-primary" id="dash-quick-expense">
          <i data-lucide="plus"></i>
          <span>Nova despesa</span>
        </button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <div class="kpi-label"><span>Saldo total</span><i data-lucide="wallet"></i></div>
        <div class="kpi-value">${formatBRL(totalBalance, hideValues)}</div>
        <span class="card-subtitle">Acumulado no período acessível</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Receitas</span><i data-lucide="trending-up"></i></div>
        <div class="kpi-value" style="color:var(--color-success);">${formatBRL(monthIncome, hideValues)}</div>
        <span class="card-subtitle">Entradas no filtro atual</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Despesas</span><i data-lucide="trending-down"></i></div>
        <div class="kpi-value" style="color:var(--color-danger);">${formatBRL(monthExpense, hideValues)}</div>
        <span class="card-subtitle">Saídas no filtro atual</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Saldo disponível</span><i data-lucide="piggy-bank"></i></div>
        <div class="kpi-value">${formatBRL(availableBalance, hideValues)}</div>
        <span class="card-subtitle">Receitas menos despesas</span>
      </div>
    </div>

    <div class="charts-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Evolução Financeira e Fluxo</h3>
            <p class="card-subtitle">Receitas e despesas dos últimos 6 meses</p>
          </div>
        </div>
        <div class="chart-box"><canvas id="chart-evolution"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Despesas por Categoria</h3>
            <p class="card-subtitle">Distribuição no período selecionado</p>
          </div>
        </div>
        <div class="chart-box"><canvas id="chart-categories"></canvas></div>
      </div>
    </div>

    <div class="card" style="margin-bottom:20px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Receitas vs Despesas</h3>
          <p class="card-subtitle">Comparativo mensal consolidado</p>
        </div>
      </div>
      <div class="chart-box" style="height:220px;"><canvas id="chart-comparison"></canvas></div>
    </div>

    <div class="dashboard-bottom-grid">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Últimas Transações</h3>
          <button type="button" class="btn btn-ghost" data-nav="transactions" style="padding:6px 10px;font-size:12.5px;">Ver todas</button>
        </div>
        ${latestTransactions.length === 0 ? `
          <div class="empty-state">
            <i data-lucide="receipt"></i>
            <p>Nenhuma transação registrada neste período.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table class="ds-table">
              <tbody>
                ${latestTransactions.map((t) => `
                  <tr data-tx-detail="${t.id}" style="cursor:pointer;">
                    <td>
                      <strong>${escapeHtml(t.description || t.category)}</strong>
                      <div class="card-subtitle">${escapeHtml(t.category)} • ${formatDateBR(t.date)}</div>
                    </td>
                    <td style="text-align:right;font-weight:700;color:${t.type === 'income' ? 'var(--color-success)' : 'var(--color-danger)'};">
                      ${t.type === 'income' ? '+' : '-'} ${formatBRL(t.amount, hideValues)}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div style="display:grid;gap:16px;">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Metas Financeiras</h3>
            <button type="button" class="btn btn-ghost" data-nav="planning" style="padding:6px 10px;font-size:12.5px;">Gerenciar</button>
          </div>
          ${goals.length === 0 ? `
            <div class="empty-state" style="padding:18px;">
              <i data-lucide="target"></i>
              <p>Crie sua primeira meta financeira.</p>
            </div>
          ` : goals.slice(0, 3).map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, (g.currentAmount / g.targetAmount) * 100) : 0;
            return `
              <div style="margin-bottom:12px;">
                <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px;">
                  <strong>${escapeHtml(g.title)}</strong>
                  <span>${pct.toFixed(0)}%</span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%;"></div></div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Contas Próximas / Recorrentes</h3>
          </div>
          ${upcomingBills.length === 0 ? `
            <p class="card-subtitle">Nenhuma conta pendente ou recorrente cadastrada.</p>
          ` : upcomingBills.map((b) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border-subtle);font-size:13px;">
              <div>
                <strong>${escapeHtml(b.description || b.category)}</strong>
                <div class="card-subtitle">${formatDateBR(b.date)} • ${escapeHtml(b.recurrence)}</div>
              </div>
              <strong>${formatBRL(b.amount, hideValues)}</strong>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  hydrateIcons(container);
  renderDashboardCharts(visibleTx, categoryMap, state.theme);

  container.querySelector('#dash-refresh-btn').addEventListener('click', async () => {
    await actions.refreshData();
    showToast('Dados sincronizados!');
  });
  container.querySelector('#dash-period-filter').addEventListener('change', (e) => {
    actions.setFilter({ periodFilter: e.target.value });
  });
  container.querySelector('#dash-month-picker').addEventListener('change', (e) => {
    actions.setFilter({ selectedMonth: e.target.value, periodFilter: 'month' });
  });
  container.querySelector('#dash-toggle-hide').addEventListener('click', actions.toggleHideValues);

  container.querySelector('#dash-quick-income').addEventListener('click', () => {
    modalQuickTransaction({
      type: 'income',
      onSubmit: async (data) => {
        await saveTransaction(state.user.uid, data);
        showToast('Receita registrada!');
        await actions.refreshData();
      }
    });
  });

  container.querySelector('#dash-quick-expense').addEventListener('click', () => {
    modalQuickTransaction({
      type: 'expense',
      onSubmit: async (data) => {
        await saveTransaction(state.user.uid, data);
        showToast('Despesa registrada!');
        await actions.refreshData();
      }
    });
  });

  container.querySelectorAll('[data-tx-detail]').forEach((row) => {
    row.addEventListener('click', () => {
      const tx = visibleTx.find((x) => x.id === row.dataset.txDetail);
      if (tx) modalTransactionDetails(tx, hideValues);
    });
  });

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.nav));
  });
}

function renderDashboardCharts(transactions, categoryMap, theme = 'dark') {
  const isDark = theme === 'dark';
  const textColor = isDark ? 'rgba(247, 248, 245, 0.72)' : 'rgba(18, 20, 16, 0.75)';
  const gridColor = isDark ? 'rgba(233, 236, 230, 0.08)' : 'rgba(11, 13, 10, 0.08)';

  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const incomeSeries = months.map((m) =>
    transactions.filter((t) => t.type === 'income' && String(t.date || '').startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0)
  );
  const expenseSeries = months.map((m) =>
    transactions.filter((t) => t.type === 'expense' && String(t.date || '').startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0)
  );
  const balanceSeries = incomeSeries.map((inc, idx) => inc - expenseSeries[idx]);

  const evoCtx = document.getElementById('chart-evolution');
  if (evoCtx) {
    charts.push(new Chart(evoCtx, {
      type: 'line',
      data: {
        labels: months,
        datasets: [
          {
            label: 'Saldo líquido',
            data: balanceSeries,
            borderColor: '#B7F36B',
            backgroundColor: 'rgba(183, 243, 107, 0.14)',
            fill: true,
            tension: 0.35
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: textColor }, grid: { color: gridColor } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    }));
  }

  const catLabels = Object.keys(categoryMap);
  const catValues = Object.values(categoryMap);
  const catCtx = document.getElementById('chart-categories');
  if (catCtx) {
    charts.push(new Chart(catCtx, {
      type: 'doughnut',
      data: {
        labels: catLabels.length ? catLabels : ['Sem dados'],
        datasets: [{
          data: catValues.length ? catValues : [1],
          backgroundColor: ['#B7F36B', '#679D31', '#E9ECE6', '#8FC94F', '#4E7A24', '#A8D96C', '#34402E'],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor } } }
      }
    }));
  }

  const compCtx = document.getElementById('chart-comparison');
  if (compCtx) {
    charts.push(new Chart(compCtx, {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          { label: 'Receitas', data: incomeSeries, backgroundColor: '#B7F36B', borderRadius: 6 },
          { label: 'Despesas', data: expenseSeries, backgroundColor: '#679D31', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor } } },
        scales: {
          x: { ticks: { color: textColor }, grid: { color: gridColor } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    }));
  }
}
