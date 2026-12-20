import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  removeTransaction,
  saveTransaction
} from '../services/firestore.js';
import {
  escapeHtml,
  exportTransactionsCSV,
  exportTransactionsPDF,
  formatBRL,
  formatDateBR
} from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import {
  modalConfirmDelete,
  modalConfirmTransfer,
  modalQuickTransaction,
  modalTransactionDetails,
  modalUpgradePro,
  openCustomModal,
  showToast
} from '../utils/modals.js';

export function renderTransactionsPage(container, state, actions) {
  const { transactions, hideValues, userProfile } = state;
  const isPro = userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active');

  let searchQuery = '';
  let typeFilter = 'all';
  let categoryFilter = 'all';

  const allCategories = [...new Set([...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES])];

  function renderList() {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);
    const cutoffIso = cutoff.toISOString().slice(0, 10);

    const base = isPro ? transactions : transactions.filter((t) => String(t.date || '') >= cutoffIso);
    const filtered = base.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (searchQuery) {
        const hay = `${t.description || ''} ${t.category || ''} ${t.paymentMethod || ''}`.toLowerCase();
        if (!hay.includes(searchQuery.toLowerCase())) return false;
      }
      return true;
    });

    const tbody = container.querySelector('#tx-table-body');
    if (!tbody) return;

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state">
              <i data-lucide="search-x"></i>
              <p>Nenhuma movimentação encontrada com os filtros atuais.</p>
            </div>
          </td>
        </tr>
      `;
      hydrateIcons(tbody);
      return;
    }

    tbody.innerHTML = filtered.map((t) => `
      <tr>
        <td>${formatDateBR(t.date)}</td>
        <td>
          <strong>${escapeHtml(t.description || t.category)}</strong>
          <div class="card-subtitle">${escapeHtml(t.paymentMethod || 'Pix')} • ${escapeHtml(t.recurrence || 'unica')}</div>
        </td>
        <td><span class="badge badge-neutral">${escapeHtml(t.category)}</span></td>
        <td><span class="badge ${t.type === 'income' ? 'badge-success' : 'badge-danger'}">${t.type === 'income' ? 'Receita' : 'Despesa'}</span></td>
        <td style="font-weight:700;color:${t.type === 'income' ? 'var(--color-success)' : 'var(--color-danger)'};">
          ${t.type === 'income' ? '+' : '-'} ${formatBRL(t.amount, hideValues)}
        </td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="btn-icon" data-view-tx="${t.id}" title="Detalhes"><i data-lucide="eye"></i></button>
          <button type="button" class="btn-icon" data-edit-tx="${t.id}" title="Editar"><i data-lucide="pencil"></i></button>
          <button type="button" class="btn-icon" data-del-tx="${t.id}" title="Excluir"><i data-lucide="trash-2"></i></button>
        </td>
      </tr>
    `).join('');

    hydrateIcons(tbody);

    tbody.querySelectorAll('[data-view-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = base.find((x) => x.id === btn.dataset.viewTx);
        if (tx) modalTransactionDetails(tx, hideValues);
      });
    });

    tbody.querySelectorAll('[data-edit-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = base.find((x) => x.id === btn.dataset.editTx);
        if (!tx) return;
        modalQuickTransaction({
          type: tx.type,
          initial: tx,
          onSubmit: async (updated) => {
            await saveTransaction(state.user.uid, updated, tx.id);
            showToast('Transação atualizada!');
            await actions.refreshData();
          }
        });
      });
    });

    tbody.querySelectorAll('[data-del-tx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await modalConfirmDelete('esta transação');
        if (!ok) return;
        await removeTransaction(btn.dataset.delTx);
        showToast('Transação excluída.');
        await actions.refreshData();
      });
    });
  }

  container.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:18px;">
      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn btn-primary" id="tx-new-income">
          <i data-lucide="plus-circle"></i>
          <span>Nova Receita</span>
        </button>
        <button type="button" class="btn btn-secondary" id="tx-new-expense">
          <i data-lucide="minus-circle"></i>
          <span>Nova Despesa</span>
        </button>
        <button type="button" class="btn btn-secondary" id="tx-transfer-btn">
          <i data-lucide="arrow-left-right"></i>
          <span>Transferência</span>
        </button>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:10px;">
        <button type="button" class="btn btn-secondary" id="tx-export-csv">
          <i data-lucide="file-spreadsheet"></i>
          <span>CSV ${!isPro ? '(Pro)' : ''}</span>
        </button>
        <button type="button" class="btn btn-secondary" id="tx-export-pdf">
          <i data-lucide="file-text"></i>
          <span>PDF ${!isPro ? '(Pro)' : ''}</span>
        </button>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px;">
      <div class="form-grid-2" style="grid-template-columns:2fr 1fr 1fr;">
        <div class="form-group">
          <label class="form-label">Pesquisar</label>
          <input type="search" id="tx-search" class="form-control" placeholder="Buscar por descrição, categoria ou pagamento..." />
        </div>
        <div class="form-group">
          <label class="form-label">Tipo</label>
          <select id="tx-type-filter" class="form-control">
            <option value="all">Todos</option>
            <option value="income">Receitas</option>
            <option value="expense">Despesas</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Categoria</label>
          <select id="tx-cat-filter" class="form-control">
            <option value="all">Todas</option>
            ${allCategories.map((c) => `<option value="${c}">${c}</option>`).join('')}
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="ds-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Descrição</th>
              <th>Categoria</th>
              <th>Tipo</th>
              <th>Valor</th>
              <th style="text-align:right;">Ações</th>
            </tr>
          </thead>
          <tbody id="tx-table-body"></tbody>
        </table>
      </div>
    </div>
  `;

  hydrateIcons(container);
  renderList();

  container.querySelector('#tx-search').addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderList();
  });
  container.querySelector('#tx-type-filter').addEventListener('change', (e) => {
    typeFilter = e.target.value;
    renderList();
  });
  container.querySelector('#tx-cat-filter').addEventListener('change', (e) => {
    categoryFilter = e.target.value;
    renderList();
  });

  container.querySelector('#tx-new-income').addEventListener('click', () => {
    modalQuickTransaction({
      type: 'income',
      onSubmit: async (data) => {
        await saveTransaction(state.user.uid, data);
        showToast('Receita adicionada!');
        await actions.refreshData();
      }
    });
  });

  container.querySelector('#tx-new-expense').addEventListener('click', () => {
    modalQuickTransaction({
      type: 'expense',
      onSubmit: async (data) => {
        await saveTransaction(state.user.uid, data);
        showToast('Despesa adicionada!');
        await actions.refreshData();
      }
    });
  });

  container.querySelector('#tx-transfer-btn').addEventListener('click', () => {
    openCustomModal({
      title: 'Registrar Transferência',
      bodyHtml: `
        <form id="transfer-form" class="form-grid">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Conta de origem</label>
              <input type="text" name="from" class="form-control" required value="Conta Corrente" />
            </div>
            <div class="form-group">
              <label class="form-label">Conta de destino</label>
              <input type="text" name="to" class="form-control" required value="Reserva / Investimentos" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Valor (R$)</label>
            <input type="number" step="0.01" min="0.01" name="amount" class="form-control" required />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" class="btn btn-primary">Continuar</button>
          </div>
        </form>
      `,
      onMount(modalEl, close) {
        modalEl.querySelector('#transfer-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const from = String(fd.get('from'));
          const to = String(fd.get('to'));
          const amount = Number(fd.get('amount'));
          close();
          const confirmed = await modalConfirmTransfer({ from, to, amount });
          if (confirmed) {
            await saveTransaction(state.user.uid, {
              type: 'expense',
              category: 'Outros',
              amount,
              date: new Date().toISOString().slice(0, 10),
              description: `Transferência: ${from} → ${to}`,
              paymentMethod: 'Transferência Bancária',
              recurrence: 'unica'
            });
            showToast('Transferência registrada!');
            await actions.refreshData();
          }
        });
      }
    });
  });

  container.querySelector('#tx-export-csv').addEventListener('click', () => {
    if (!isPro) {
      return modalUpgradePro('A exportação em CSV é exclusiva do DS Finance Pro.', () => actions.navigate('plans'));
    }
    exportTransactionsCSV(transactions);
    showToast('Arquivo CSV exportado!');
  });

  container.querySelector('#tx-export-pdf').addEventListener('click', () => {
    if (!isPro) {
      return modalUpgradePro('A exportação em PDF é exclusiva do DS Finance Pro.', () => actions.navigate('plans'));
    }
    exportTransactionsPDF(transactions, userProfile?.name);
    showToast('Relatório PDF gerado!');
  });
}
