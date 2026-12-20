import './styles/tokens.css';
import './styles/components.css';
import './styles/pages.css';

import { apiRequest } from './services/api.js';
import { ensureUserProfile, logoutUser, subscribeAuthState } from './services/firebase.js';
import { listBudgets, listGoals, listTransactions } from './services/firestore.js';
import { hydrateIcons } from './utils/icons.js';
import { modalConfirmLogout, modalQuickSettings } from './utils/modals.js';

import { renderAdminPage } from './pages/admin.js';
import { renderAiPage } from './pages/ai.js';
import { renderAuthPage } from './pages/auth.js';
import { renderDashboardPage } from './pages/dashboard.js';
import { renderPlansPage } from './pages/plans.js';
import { renderPlanningPage } from './pages/planning.js';
import { renderSettingsPage } from './pages/settings.js';
import { renderShoppingPage } from './pages/shopping.js';
import { renderTransactionsPage } from './pages/transactions.js';

const PAGE_TITLES = {
  dashboard: 'Dashboard Financeiro',
  transactions: 'Controle Financeiro',
  planning: 'Planejamento Financeiro',
  ai: 'DS AI — Assistente',
  shopping: 'DS Shopping',
  plans: 'Planos e Assinatura',
  admin: 'Painel Administrativo',
  settings: 'Configurações'
};

const state = {
  user: null,
  userProfile: null,
  currentPage: 'dashboard',
  theme: localStorage.getItem('ds_theme') || 'dark',
  hideValues: localStorage.getItem('ds_hide_values') === 'true',
  selectedMonth: new Date().toISOString().slice(0, 7),
  periodFilter: 'month',
  transactions: [],
  budgets: [],
  goals: []
};

document.documentElement.setAttribute('data-theme', state.theme);

const actions = {
  navigate(page) {
    state.currentPage = page;
    renderApp();
  },
  toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('ds_theme', state.theme);
    document.documentElement.setAttribute('data-theme', state.theme);
    renderApp();
  },
  toggleHideValues() {
    state.hideValues = !state.hideValues;
    localStorage.setItem('ds_hide_values', String(state.hideValues));
    renderApp();
  },
  setFilter(patch) {
    Object.assign(state, patch);
    renderCurrentPage();
  },
  async refreshUserProfile() {
    if (!state.user) return;
    try {
      const apiUser = await apiRequest('/auth/me');
      state.userProfile = { ...(state.userProfile || {}), ...apiUser };
    } catch {
      state.userProfile = await ensureUserProfile(state.user);
    }
  },
  async refreshData() {
    if (!state.user) return;
    const [txs, budgets, goals] = await Promise.all([
      listTransactions(state.user.uid).catch(() => []),
      listBudgets(state.user.uid).catch(() => []),
      listGoals(state.user.uid).catch(() => [])
    ]);
    state.transactions = txs;
    state.budgets = budgets;
    state.goals = goals;
    renderCurrentPage();
  }
};

function renderCurrentPage() {
  const outlet = document.getElementById('page-outlet');
  if (!outlet) return;

  switch (state.currentPage) {
    case 'dashboard':
      return renderDashboardPage(outlet, state, actions);
    case 'transactions':
      return renderTransactionsPage(outlet, state, actions);
    case 'planning':
      return renderPlanningPage(outlet, state, actions);
    case 'reports':
      return renderReportsPage(outlet, state, actions);
    case 'ai':
      return renderAiPage(outlet, state, actions);
    case 'shopping':
      return renderShoppingPage(outlet, state, actions);
    case 'plans':
      return renderPlansPage(outlet, state, actions);
    case 'admin':
      return renderAdminPage(outlet, state, actions);
    case 'settings':
      return renderSettingsPage(outlet, state, actions);
    default:
      return renderDashboardPage(outlet, state, actions);
  }
}

function renderApp() {
  const appRoot = document.getElementById('app');
  if (!state.user) {
    renderAuthPage(appRoot);
    return;
  }

  const isAdmin = state.userProfile?.isAdmin || state.userProfile?.role === 'admin';
  const isPro = isAdmin || (state.userProfile?.plan === 'pro' && state.userProfile?.subscriptionStatus === 'active');

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: 'layout-dashboard' },
    { id: 'transactions', label: 'Controle Financeiro', icon: 'arrow-left-right' },
    { id: 'planning', label: 'Planejamento', icon: 'target' },
    { id: 'reports', label: 'Relatórios', icon: 'bar-chart-3', badge: isPro ? null : 'PRO' },
    { id: 'ai', label: 'DS AI', icon: 'bot' },
    { id: 'shopping', label: 'DS Shopping', icon: 'shopping-bag', badge: isPro ? null : 'PRO' },
    { id: 'plans', label: 'Planos', icon: 'sparkles' },
    ...(isAdmin ? [{ id: 'admin', label: 'Administração', icon: 'shield-check' }] : []),
    { id: 'settings', label: 'Configurações', icon: 'settings' }
  ];

  appRoot.innerHTML = `
    <div class="app-shell">
      <aside class="sidebar">
        <div class="sidebar-brand">
          <div class="brand-mark"><img src="/logo-ds.png" alt="DS Finance" /></div>
          <div class="sidebar-brand-text">
            <h2>DS Finance</h2>
            <span>${isPro ? 'Plano Pro' : 'Plano Free'} • V4</span>
          </div>
        </div>

        <nav class="sidebar-nav">
          ${navItems.map((item) => `
            <button type="button" class="nav-item ${state.currentPage === item.id ? 'active' : ''}" data-nav-page="${item.id}">
              <i data-lucide="${item.icon}"></i>
              <span>${item.label}</span>
              ${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
            </button>
          `).join('')}
        </nav>

        <div class="sidebar-footer">
          <button type="button" class="nav-item" id="sidebar-theme-btn">
            <i data-lucide="${state.theme === 'dark' ? 'sun' : 'moon'}"></i>
            <span>${state.theme === 'dark' ? 'Tema Claro' : 'Tema Escuro'}</span>
          </button>
          <button type="button" class="nav-item" id="sidebar-logout-btn">
            <i data-lucide="log-out"></i>
            <span>Sair</span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-title" style="display:flex;align-items:center;gap:10px;">
            <div class="brand-mark mobile-only" style="width:34px;height:34px;"><img src="/logo-ds.png" alt="DS Finance" /></div>
            <h1>${PAGE_TITLES[state.currentPage] || 'DS Finance'}</h1>
          </div>
          <div class="topbar-actions">
            <button type="button" class="btn-icon" id="topbar-theme-btn" title="Alternar tema">
              <i data-lucide="${state.theme === 'dark' ? 'sun' : 'moon'}"></i>
            </button>
            <button type="button" class="btn-icon" id="topbar-quick-btn" title="Configurações rápidas">
              <i data-lucide="sliders-horizontal"></i>
            </button>
            <button type="button" class="btn-icon" id="topbar-settings-btn" title="Configurações">
              <i data-lucide="settings"></i>
            </button>
            <button type="button" class="btn-icon" id="topbar-logout-btn" title="Sair da conta">
              <i data-lucide="log-out"></i>
            </button>
          </div>
        </header>

        <main class="page-content" id="page-outlet"></main>
      </div>

      <nav class="mobile-bottom-nav">
        ${['dashboard', 'transactions', 'planning', 'ai', 'settings'].map((id) => {
          const item = navItems.find((n) => n.id === id);
          const shortLabel =
            id === 'transactions' ? 'Finanças' :
            id === 'planning' ? 'Metas' :
            id === 'settings' ? 'Config.' :
            item.label;
          return `
            <button type="button" class="mobile-nav-btn ${state.currentPage === id ? 'active' : ''}" data-nav-page="${id}">
              <i data-lucide="${item.icon}"></i>
              <span>${shortLabel}</span>
            </button>
          `;
        }).join('')}
      </nav>
    </div>
  `;

  hydrateIcons(appRoot);

  async function handleLogout() {
    if (await modalConfirmLogout()) {
      await logoutUser();
    }
  }

  appRoot.querySelectorAll('[data-nav-page]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.navPage));
  });

  appRoot.querySelector('#sidebar-theme-btn').addEventListener('click', actions.toggleTheme);
  appRoot.querySelector('#topbar-theme-btn').addEventListener('click', actions.toggleTheme);
  appRoot.querySelector('#topbar-settings-btn').addEventListener('click', () => actions.navigate('settings'));
  appRoot.querySelector('#topbar-logout-btn').addEventListener('click', handleLogout);
  appRoot.querySelector('#topbar-quick-btn').addEventListener('click', () => {
    modalQuickSettings({
      theme: state.theme,
      onToggleTheme: actions.toggleTheme,
      hideValues: state.hideValues,
      onToggleHideValues: actions.toggleHideValues,
      onOpenSettings: () => actions.navigate('settings'),
      onLogout: handleLogout
    });
  });

  appRoot.querySelector('#sidebar-logout-btn').addEventListener('click', handleLogout);

  renderCurrentPage();
}

subscribeAuthState(async (user) => {
  state.user = user;
  if (!user) {
    state.userProfile = null;
    state.transactions = [];
    state.budgets = [];
    state.goals = [];
    renderApp();
    return;
  }

  await actions.refreshUserProfile();
  await actions.refreshData();
  renderApp();
});
