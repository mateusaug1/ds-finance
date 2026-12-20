import Chart from 'chart.js/auto';
import {
  escapeHtml,
  exportTransactionsCSV,
  exportTransactionsPDF,
  formatBRL,
  formatDateBR
} from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { showToast } from '../utils/modals.js';

let reportCharts = [];

function destroyReportCharts() {
  reportCharts.forEach((c) => c.destroy());
  reportCharts = [];
}

export function renderReportsPage(container, state, actions) {
  destroyReportCharts();

  const { transactions, hideValues, userProfile, theme } = state;
  const isPro = userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active');

  if (!isPro) {
    container.innerHTML = `
      <div class="card" style="max-width:680px;">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <i data-lucide="bar-chart-3" style="color:var(--accent-primary);width:26px;height:26px;"></i>
          <div>
            <h2 style="margin:0;">Relatórios Avançados</h2>
            <span class="badge badge-success" style="margin-top:4px;">Recurso DS Finance Pro</span>
          </div>
        </div>
        <p style="color:var(--text-secondary);line-height:1.6;">
          Tenha visão anual de 12 meses, taxa de poupança, distribuição por forma de pagamento, ranking das maiores despesas e exportação completa em PDF e CSV.
        </p>
        <button type="button" class="btn btn-primary" id="reports-go-pro" style="margin-top:10px;">
          <i data-lucide="zap"></i>
          <span>Assinar Pro por R$ 9,90/mês</span>
        </button>
      </div>
    `;
    hydrateIcons(container);
    container.querySelector('#reports-go-pro').addEventListener('click', () => actions.navigate('plans'));
    return;
  }

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const savingsRate = totalIncome > 0 ? (((totalIncome - totalExpense) / totalIncome) * 100) : 0;

  const paymentMap = {};
  transactions.filter((t) => t.type === 'expense').forEach((t) => {
    const method = t.paymentMethod || 'Pix';
    paymentMap[method] = (paymentMap[method] || 0) + (Number(t.amount) || 0);
  });

  const topExpenses = [...transactions]
    .filter((t) => t.type === 'expense')
    .sort((a, b) => (Number(b.amount) || 0) - (Number(a.amount) || 0))
    .slice(0, 5);

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;">
      <div>
        <h2 style="margin:0;font-size:20px;">Relatórios Avançados</h2>
        <p class="card-subtitle">Histórico completo e análises consolidadas (Plano Pro)</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary" id="rep-export-csv">
          <i data-lucide="file-spreadsheet"></i>
          <span>Exportar CSV</span>
        </button>
        <button type="button" class="btn btn-primary" id="rep-export-pdf">
          <i data-lucide="file-text"></i>
          <span>Exportar PDF</span>
        </button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="card kpi-card">
        <div class="kpi-label"><span>Taxa de Poupança</span><i data-lucide="percent"></i></div>
        <div class="kpi-value" style="color:var(--accent-primary);">${savingsRate.toFixed(1)}%</div>
        <span class="card-subtitle">Economia sobre receitas totais</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Receitas Totais</span><i data-lucide="arrow-up-right"></i></div>
        <div class="kpi-value" style="color:var(--color-success);">${formatBRL(totalIncome, hideValues)}</div>
        <span class="card-subtitle">Histórico completo</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Despesas Totais</span><i data-lucide="arrow-down-right"></i></div>
        <div class="kpi-value" style="color:var(--color-danger);">${formatBRL(totalExpense, hideValues)}</div>
        <span class="card-subtitle">Histórico completo</span>
      </div>
      <div class="card kpi-card">
        <div class="kpi-label"><span>Movimentações</span><i data-lucide="layers"></i></div>
        <div class="kpi-value">${transactions.length}</div>
        <span class="card-subtitle">Registros analisados</span>
      </div>
    </div>

    <div class="charts-grid">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Fluxo de Caixa (12 Meses)</h3>
            <p class="card-subtitle">Receitas vs Despesas no último ano</p>
          </div>
        </div>
        <div class="chart-box"><canvas id="rep-chart-annual"></canvas></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Gastos por Forma de Pagamento</h3>
            <p class="card-subtitle">Pix, Cartão, Boleto e outros</p>
          </div>
        </div>
        <div class="chart-box"><canvas id="rep-chart-payments"></canvas></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Top 5 Maiores Despesas</h3>
      </div>
      ${topExpenses.length === 0 ? `
        <p class="card-subtitle">Nenhuma despesa registrada.</p>
      ` : `
        <div class="table-wrap">
          <table class="ds-table">
            <thead>
              <tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pagamento</th><th>Valor</th></tr>
            </thead>
            <tbody>
              ${topExpenses.map((t) => `
                <tr>
                  <td>${formatDateBR(t.date)}</td>
                  <td><strong>${escapeHtml(t.description || t.category)}</strong></td>
                  <td><span class="badge badge-neutral">${escapeHtml(t.category)}</span></td>
                  <td>${escapeHtml(t.paymentMethod || 'Pix')}</td>
                  <td style="font-weight:700;color:var(--color-danger);">${formatBRL(t.amount, hideValues)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `}
    </div>
  `;

  hydrateIcons(container);
  renderReportsCharts(transactions, paymentMap, theme);

  container.querySelector('#rep-export-csv').addEventListener('click', () => {
    exportTransactionsCSV(transactions);
    showToast('CSV completo exportado!');
  });
  container.querySelector('#rep-export-pdf').addEventListener('click', () => {
    exportTransactionsPDF(transactions, userProfile?.name);
    showToast('Relatório PDF completo gerado!');
  });
}

function renderReportsCharts(transactions, paymentMap, theme = 'dark') {
  const isDark = theme === 'dark';
  const textColor = isDark ? 'rgba(247, 248, 245, 0.72)' : 'rgba(18, 20, 16, 0.75)';
  const gridColor = isDark ? 'rgba(233, 236, 230, 0.08)' : 'rgba(11, 13, 10, 0.08)';

  const months = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const inc = months.map((m) =>
    transactions.filter((t) => t.type === 'income' && String(t.date || '').startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0)
  );
  const exp = months.map((m) =>
    transactions.filter((t) => t.type === 'expense' && String(t.date || '').startsWith(m)).reduce((s, t) => s + (Number(t.amount) || 0), 0)
  );

  const annualCtx = document.getElementById('rep-chart-annual');
  if (annualCtx) {
    reportCharts.push(new Chart(annualCtx, {
      type: 'bar',
      data: {
        labels: months,
        datasets: [
          { label: 'Receitas', data: inc, backgroundColor: '#B7F36B', borderRadius: 5 },
          { label: 'Despesas', data: exp, backgroundColor: '#679D31', borderRadius: 5 }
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

  const payLabels = Object.keys(paymentMap);
  const payValues = Object.values(paymentMap);
  const payCtx = document.getElementById('rep-chart-payments');
  if (payCtx) {
    reportCharts.push(new Chart(payCtx, {
      type: 'doughnut',
      data: {
        labels: payLabels.length ? payLabels : ['Sem dados'],
        datasets: [{
          data: payValues.length ? payValues : [1],
          backgroundColor: ['#B7F36B', '#679D31', '#E9ECE6', '#8FC94F', '#4E7A24', '#34402E'],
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
}
