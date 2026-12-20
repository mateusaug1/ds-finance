import Swal from 'sweetalert2';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS
} from '../services/firestore.js';
import { escapeHtml, formatBRL, formatDateBR } from './format.js';
import { hydrateIcons } from './icons.js';

function dsSwal(options = {}) {
  return Swal.fire({
    customClass: {
      popup: 'ds-swal',
      confirmButton: 'btn btn-primary',
      cancelButton: 'btn btn-secondary'
    },
    buttonsStyling: false,
    ...options
  });
}

export function showToast(title, icon = 'success') {
  return Swal.fire({
    toast: true,
    position: 'top-end',
    icon,
    title,
    showConfirmButton: false,
    timer: 3200,
    timerProgressBar: true,
    customClass: { popup: 'ds-swal' }
  });
}

// 1. Boas-vindas
export function modalWelcome(userName) {
  return dsSwal({
    title: `Bem-vindo ao DS Finance, ${escapeHtml(userName)}`,
    text: 'Controle seu dinheiro. Organize seu futuro. Seu painel financeiro já está pronto.',
    icon: 'success',
    confirmButtonText: 'Começar agora'
  });
}

// 2. Confirmação de exclusão
export async function modalConfirmDelete(label = 'este registro') {
  const res = await dsSwal({
    title: 'Confirmar exclusão',
    text: `Deseja realmente excluir ${label}? Esta ação não poderá ser desfeita.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sim, excluir',
    cancelButtonText: 'Cancelar'
  });
  return res.isConfirmed;
}

// 3 & 4. Cadastro rápido de receita / despesa (e edição)
export function modalQuickTransaction({ type = 'expense', initial = null, onSubmit }) {
  const isIncome = type === 'income';
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const today = new Date().toISOString().slice(0, 10);

  openCustomModal({
    title: initial
      ? `Editar ${isIncome ? 'Receita' : 'Despesa'}`
      : isIncome
        ? 'Nova Receita Rápida'
        : 'Nova Despesa Rápida',
    bodyHtml: `
      <form id="tx-modal-form" class="form-grid">
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Valor (R$)</label>
            <input type="number" step="0.01" min="0.01" name="amount" class="form-control" required value="${initial ? Number(initial.amount) : ''}" placeholder="0,00" />
          </div>
          <div class="form-group">
            <label class="form-label">Data</label>
            <input type="date" name="date" class="form-control" required value="${initial?.date || today}" />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Categoria</label>
            <select name="category" class="form-control">
              ${categories.map((c) => `<option value="${c}" ${initial?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Forma de pagamento</label>
            <select name="paymentMethod" class="form-control">
              ${PAYMENT_METHODS.map((m) => `<option value="${m}" ${initial?.paymentMethod === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-group">
            <label class="form-label">Recorrência</label>
            <select name="recurrence" class="form-control">
              <option value="unica" ${initial?.recurrence === 'unica' ? 'selected' : ''}>Única</option>
              <option value="mensal" ${initial?.recurrence === 'mensal' ? 'selected' : ''}>Mensal</option>
              <option value="semanal" ${initial?.recurrence === 'semanal' ? 'selected' : ''}>Semanal</option>
              <option value="anual" ${initial?.recurrence === 'anual' ? 'selected' : ''}>Anual</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select name="status" class="form-control">
              <option value="pago" ${initial?.status === 'pago' ? 'selected' : ''}>Efetivado</option>
              <option value="pendente" ${initial?.status === 'pendente' ? 'selected' : ''}>Pendente / A vencer</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Descrição</label>
          <input type="text" name="description" class="form-control" maxlength="120" value="${escapeHtml(initial?.description || '')}" placeholder="Ex.: Supermercado, Salário mensal..." />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:8px;">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${initial ? 'Salvar alterações' : 'Registrar'}</button>
        </div>
      </form>
    `,
    onMount(modalEl, close) {
      modalEl.querySelector('#tx-modal-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        await onSubmit({
          type,
          amount: Number(fd.get('amount')),
          date: fd.get('date'),
          category: fd.get('category'),
          paymentMethod: fd.get('paymentMethod'),
          recurrence: fd.get('recurrence'),
          status: fd.get('status'),
          description: String(fd.get('description') || '').trim()
        });
        close();
      });
    }
  });
}

// 5. Confirmação de transferência
export async function modalConfirmTransfer({ from, to, amount }) {
  const res = await dsSwal({
    title: 'Confirmar transferência',
    html: `Transferir <strong>${formatBRL(amount)}</strong> de <strong>${escapeHtml(from)}</strong> para <strong>${escapeHtml(to)}</strong>?`,
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Confirmar transferência',
    cancelButtonText: 'Cancelar'
  });
  return res.isConfirmed;
}

// 6. Aviso de orçamento
export function modalBudgetWarning(category, percentUsed) {
  return dsSwal({
    title: 'Aviso de Orçamento',
    html: `A categoria <strong>${escapeHtml(category)}</strong> atingiu <strong>${percentUsed.toFixed(0)}%</strong> do limite mensal definido.`,
    icon: 'warning',
    confirmButtonText: 'Entendi'
  });
}

// 7. Meta alcançada
export function modalGoalAchieved(goalTitle) {
  return dsSwal({
    title: 'Meta Financeira Alcançada',
    html: `Parabéns! Você atingiu 100% da meta <strong>${escapeHtml(goalTitle)}</strong>.`,
    icon: 'success',
    confirmButtonText: 'Continuar'
  });
}

// 8. Upgrade para Pro
export async function modalUpgradePro(reason, onGoToPlans) {
  const res = await dsSwal({
    title: 'DS Finance Pro',
    html: `${escapeHtml(reason || 'Desbloqueie DS AI ampliada, DS Shopping, Compra Inteligente, metas ilimitadas e exportação PDF/CSV.')}<br><br><strong>Apenas R$ 9,90/mês</strong>`,
    icon: 'info',
    showCancelButton: true,
    confirmButtonText: 'Ver Plano Pro',
    cancelButtonText: 'Agora não'
  });
  if (res.isConfirmed && onGoToPlans) onGoToPlans();
}

// 9. Comparação de planos
export function modalComparePlans(onSubscribe) {
  openCustomModal({
    title: 'Comparação de Planos DS Finance',
    bodyHtml: `
      <div class="table-wrap">
        <table class="ds-table">
          <thead>
            <tr>
              <th>Recurso</th>
              <th>Free (R$ 0)</th>
              <th>Pro (R$ 9,90/mês)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Dashboard e gráficos</td><td>Básico</td><td>Avançado</td></tr>
            <tr><td>Metas financeiras</td><td>Até 2 metas</td><td>Ilimitadas</td></tr>
            <tr><td>Histórico</td><td>30 dias</td><td>Completo</td></tr>
            <tr><td>Exportação PDF e CSV</td><td>Não</td><td>Sim</td></tr>
            <tr><td>DS AI</td><td>Limite padrão</td><td>Limite ampliado</td></tr>
            <tr><td>DS Shopping & Compra Inteligente</td><td>Não</td><td>Sim</td></tr>
          </tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
        <button type="button" class="btn btn-secondary" data-close-modal>Fechar</button>
        <button type="button" class="btn btn-primary" id="modal-go-pro">Assinar Pro por R$ 9,90/mês</button>
      </div>
    `,
    onMount(modalEl, close) {
      modalEl.querySelector('#modal-go-pro').addEventListener('click', () => {
        close();
        if (onSubscribe) onSubscribe();
      });
    }
  });
}

// 10. Confirmação de cancelamento
export async function modalConfirmCancellation() {
  const res = await dsSwal({
    title: 'Cancelar assinatura Pro?',
    text: 'Você voltará para o plano DS Finance Free e perderá acesso aos recursos Pro.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Confirmar cancelamento',
    cancelButtonText: 'Manter Pro'
  });
  return res.isConfirmed;
}

// 11. Sucesso
export function modalSuccess(title, text) {
  return dsSwal({ title, text, icon: 'success', confirmButtonText: 'OK' });
}

// 12. Erro
export function modalError(title, text) {
  return dsSwal({ title: title || 'Ocorreu um erro', text: text || 'Tente novamente.', icon: 'error', confirmButtonText: 'Fechar' });
}

// 13. Logout
export async function modalConfirmLogout() {
  const res = await dsSwal({
    title: 'Sair da conta',
    text: 'Deseja encerrar sua sessão no DS Finance?',
    icon: 'question',
    showCancelButton: true,
    confirmButtonText: 'Sair',
    cancelButtonText: 'Permanecer'
  });
  return res.isConfirmed;
}

// 14. Configurações rápidas
export function modalQuickSettings({ theme, onToggleTheme, hideValues, onToggleHideValues, onOpenSettings, onLogout }) {
  openCustomModal({
    title: 'Configurações Rápidas',
    bodyHtml: `
      <div class="form-grid">
        <div class="card" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <strong>Aparência</strong>
            <p class="card-subtitle">Tema atual: ${theme === 'dark' ? 'Escuro' : 'Claro'}</p>
          </div>
          <button type="button" class="btn btn-secondary" id="quick-theme-btn">Alternar tema</button>
        </div>
        <div class="card" style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <strong>Privacidade de valores</strong>
            <p class="card-subtitle">${hideValues ? 'Valores ocultos' : 'Valores visíveis'}</p>
          </div>
          <button type="button" class="btn btn-secondary" id="quick-hide-btn">${hideValues ? 'Mostrar' : 'Ocultar'}</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:4px;">
          <button type="button" class="btn btn-secondary" id="quick-open-settings" style="flex:1;">
            <i data-lucide="settings"></i>
            <span>Configurações</span>
          </button>
          <button type="button" class="btn btn-danger" id="quick-logout-btn" style="flex:1;">
            <i data-lucide="log-out"></i>
            <span>Sair da conta</span>
          </button>
        </div>
      </div>
    `,
    onMount(modalEl, close) {
      modalEl.querySelector('#quick-theme-btn').addEventListener('click', () => {
        onToggleTheme();
        close();
      });
      modalEl.querySelector('#quick-hide-btn').addEventListener('click', () => {
        onToggleHideValues();
        close();
      });
      modalEl.querySelector('#quick-open-settings').addEventListener('click', () => {
        close();
        if (onOpenSettings) onOpenSettings();
      });
      modalEl.querySelector('#quick-logout-btn').addEventListener('click', async () => {
        close();
        if (onLogout) await onLogout();
      });
    }
  });
}

// 15. Detalhes de transação
export function modalTransactionDetails(tx, hideValues = false) {
  openCustomModal({
    title: 'Detalhes da Transação',
    bodyHtml: `
      <div class="form-grid">
        <div><span class="form-label">Tipo:</span> <strong>${tx.type === 'income' ? 'Receita' : 'Despesa'}</strong></div>
        <div><span class="form-label">Valor:</span> <strong>${formatBRL(tx.amount, hideValues)}</strong></div>
        <div><span class="form-label">Categoria:</span> <strong>${escapeHtml(tx.category)}</strong></div>
        <div><span class="form-label">Data:</span> <strong>${formatDateBR(tx.date)}</strong></div>
        <div><span class="form-label">Forma de pagamento:</span> <strong>${escapeHtml(tx.paymentMethod || 'Pix')}</strong></div>
        <div><span class="form-label">Recorrência:</span> <strong>${escapeHtml(tx.recurrence || 'unica')}</strong></div>
        <div><span class="form-label">Descrição:</span> <strong>${escapeHtml(tx.description || 'Sem descrição')}</strong></div>
      </div>
      <div style="display:flex;justify-content:flex-end;margin-top:18px;">
        <button type="button" class="btn btn-primary" data-close-modal>Fechar</button>
      </div>
    `
  });
}

// 16. Confirmação de alterações administrativas
export async function modalConfirmAdminChange(summary) {
  const res = await dsSwal({
    title: 'Confirmar alteração administrativa',
    text: summary || 'Deseja aplicar esta alteração nas configurações do sistema?',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Aplicar alteração',
    cancelButtonText: 'Cancelar'
  });
  return res.isConfirmed;
}

export function openCustomModal({ title, bodyHtml, onMount }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="ds-modal-backdrop" id="ds-modal-backdrop">
      <div class="ds-modal" role="dialog" aria-modal="true">
        <div class="ds-modal-header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="btn-icon" data-close-modal aria-label="Fechar modal">
            <i data-lucide="x"></i>
          </button>
        </div>
        <div>${bodyHtml}</div>
      </div>
    </div>
  `;
  hydrateIcons(root);

  const backdrop = root.querySelector('#ds-modal-backdrop');
  const close = () => {
    root.innerHTML = '';
  };

  root.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', close);
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  if (onMount) onMount(backdrop, close);
}
