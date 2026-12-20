import { apiRequest } from '../services/api.js';
import {
  addShoppingFavorite,
  addShoppingHistory,
  listShoppingFavorites,
  listShoppingHistory,
  removeShoppingFavorite
} from '../services/firestore.js';
import { escapeHtml, formatBRL } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalError, modalUpgradePro, openCustomModal, showToast } from '../utils/modals.js';

export async function renderShoppingPage(container, state, actions) {
  const isPro = state.userProfile?.role === 'admin' || state.userProfile?.isAdmin || (state.userProfile?.plan === 'pro' && state.userProfile?.subscriptionStatus === 'active');
  let results = [];
  let compareList = [];
  let searching = false;
  let favorites = await listShoppingFavorites(state.user.uid).catch(() => []);
  let history = await listShoppingHistory(state.user.uid).catch(() => []);

  function render() {
    if (!isPro) {
      container.innerHTML = `
        <div class="card" style="max-width:680px;">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <i data-lucide="shopping-bag" style="color:var(--accent-primary);width:26px;height:26px;"></i>
            <h2 style="margin:0;">DS Shopping e Compra Inteligente</h2>
          </div>
          <p style="color:var(--text-secondary);line-height:1.6;">
            Pesquise produtos diretamente no Mercado Livre, compare preços, salve favoritos e analise o impacto de qualquer compra no seu orçamento mensal antes de gastar.
          </p>
          <button type="button" class="btn btn-primary" id="shopping-go-pro" style="margin-top:10px;">
            <span>Assinar Pro por R$ 9,90/mês</span>
          </button>
        </div>
      `;
      hydrateIcons(container);
      container.querySelector('#shopping-go-pro').addEventListener('click', () => actions.navigate('plans'));
      return;
    }

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <form id="shopping-search-form" style="display:flex;gap:10px;flex-wrap:wrap;">
          <input type="search" id="shopping-query" class="form-control" style="flex:1;min-width:220px;" placeholder="Pesquisar no Mercado Livre (ex.: Notebook, Fone Bluetooth, Monitor)..." required />
          <button type="submit" class="btn btn-primary" ${searching ? 'disabled' : ''}>
            <i data-lucide="search"></i>
            <span>${searching ? 'Buscando...' : 'Pesquisar'}</span>
          </button>
        </form>

        ${history.length > 0 ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px;align-items:center;">
            <span class="card-subtitle">Recentes:</span>
            ${history.slice(0, 6).map((h) => `
              <button type="button" class="ai-chip" data-history-q="${escapeHtml(h.query)}">${escapeHtml(h.query)}</button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      ${compareList.length > 0 ? `
        <div class="card" style="margin-bottom:18px;">
          <div class="card-header">
            <h3 class="card-title">Comparação de Produtos (${compareList.length}/3)</h3>
            <button type="button" class="btn btn-ghost" id="clear-compare">Limpar</button>
          </div>
          <div class="table-wrap">
            <table class="ds-table">
              <thead>
                <tr><th>Produto</th><th>Preço</th><th>Condição</th><th>Frete Grátis</th><th>Link</th></tr>
              </thead>
              <tbody>
                ${compareList.map((p) => `
                  <tr>
                    <td>${escapeHtml(p.title)}</td>
                    <td><strong>${formatBRL(p.price)}</strong></td>
                    <td>${escapeHtml(p.condition)}</td>
                    <td>${p.freeShipping ? 'Sim' : 'Não'}</td>
                    <td><a href="${escapeHtml(p.permalink)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding:5px 10px;font-size:12px;">Abrir</a></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}

      <div style="display:grid;grid-template-columns:1fr;gap:18px;">
        <div class="shopping-grid">
          ${searching ? `
            <div class="card skeleton" style="height:260px;"></div>
            <div class="card skeleton" style="height:260px;"></div>
            <div class="card skeleton" style="height:260px;"></div>
          ` : results.length === 0 ? `
            <div class="card empty-state" style="grid-column:1/-1;">
              <i data-lucide="shopping-cart"></i>
              <p>Pesquise um produto para ver ofertas do Mercado Livre e simular uma Compra Inteligente.</p>
            </div>
          ` : results.map((item) => `
            <div class="card product-card">
              <img src="${escapeHtml(item.thumbnail)}" alt="${escapeHtml(item.title)}" class="product-thumb" loading="lazy" />
              <div class="product-title">${escapeHtml(item.title)}</div>
              <div class="product-price">${formatBRL(item.price)}</div>
              <div class="card-subtitle">${escapeHtml(item.condition)} ${item.freeShipping ? '• Frete grátis' : ''}</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:auto;">
                <button type="button" class="btn btn-primary" style="padding:8px;font-size:12px;" data-smart-buy="${item.id}">Compra Inteligente</button>
                <a href="${escapeHtml(item.permalink)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding:8px;font-size:12px;">Ver no ML</a>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-ghost" style="flex:1;padding:6px;font-size:12px;" data-compare-id="${item.id}">Comparar</button>
                <button type="button" class="btn btn-ghost" style="flex:1;padding:6px;font-size:12px;" data-fav-id="${item.id}">Favoritar</button>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Favoritos Salvos (${favorites.length})</h3>
          </div>
          ${favorites.length === 0 ? `
            <p class="card-subtitle">Nenhum produto favoritado ainda.</p>
          ` : `
            <div class="table-wrap">
              <table class="ds-table">
                <tbody>
                  ${favorites.map((f) => `
                    <tr>
                      <td><strong>${escapeHtml(f.title)}</strong></td>
                      <td>${formatBRL(f.price)}</td>
                      <td style="text-align:right;">
                        <a href="${escapeHtml(f.permalink)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="padding:5px 10px;font-size:12px;">Abrir</a>
                        <button type="button" class="btn-icon" data-del-fav="${f.id}"><i data-lucide="trash-2"></i></button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;

    hydrateIcons(container);

    async function runSearch(q) {
      searching = true;
      render();
      try {
        const res = await apiRequest(`/shopping/search?q=${encodeURIComponent(q)}`);
        results = res.items || [];
        await addShoppingHistory(state.user.uid, q).catch(() => {});
        history = await listShoppingHistory(state.user.uid).catch(() => history);
      } catch (err) {
        if (err.code === 'PRO_REQUIRED') {
          modalUpgradePro(err.message, () => actions.navigate('plans'));
        } else {
          modalError('Erro na pesquisa', err.message);
        }
      } finally {
        searching = false;
        render();
      }
    }

    container.querySelector('#shopping-search-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = container.querySelector('#shopping-query').value.trim();
      if (q) runSearch(q);
    });

    container.querySelectorAll('[data-history-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        container.querySelector('#shopping-query').value = btn.dataset.historyQ;
        runSearch(btn.dataset.historyQ);
      });
    });

    const clearCmp = container.querySelector('#clear-compare');
    if (clearCmp) {
      clearCmp.addEventListener('click', () => {
        compareList = [];
        render();
      });
    }

    container.querySelectorAll('[data-compare-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = results.find((r) => r.id === btn.dataset.compareId);
        if (!item) return;
        if (compareList.some((x) => x.id === item.id)) return;
        if (compareList.length >= 3) compareList.shift();
        compareList.push(item);
        render();
      });
    });

    container.querySelectorAll('[data-fav-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = results.find((r) => r.id === btn.dataset.favId);
        if (!item) return;
        await addShoppingFavorite(state.user.uid, item);
        favorites = await listShoppingFavorites(state.user.uid);
        showToast('Salvo nos favoritos!');
        render();
      });
    });

    container.querySelectorAll('[data-del-fav]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await removeShoppingFavorite(btn.dataset.delFav);
        favorites = await listShoppingFavorites(state.user.uid);
        render();
      });
    });

    container.querySelectorAll('[data-smart-buy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const item = results.find((r) => r.id === btn.dataset.smartBuy);
        if (!item) return;
        try {
          const analysis = await apiRequest('/shopping/smart-purchase', {
            method: 'POST',
            body: JSON.stringify({ price: item.price, title: item.title, query: item.title.split(' ').slice(0, 3).join(' ') })
          });

          openCustomModal({
            title: 'Compra Inteligente — Análise',
            bodyHtml: `
              <div class="form-grid">
                <div><strong>${escapeHtml(item.title)}</strong></div>
                <div class="card" style="background:var(--bg-elevated);">
                  <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                    <span>Valor do produto:</span><strong>${formatBRL(analysis.productPrice)}</strong>
                  </div>
                  <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                    <span>Saldo disponível atual:</span><strong>${formatBRL(analysis.availableBalance)}</strong>
                  </div>
                  <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                    <span>Saldo restante após compra:</span>
                    <strong style="color:${analysis.remainingBalance < 0 ? 'var(--color-danger)' : 'var(--color-success)'};">${formatBRL(analysis.remainingBalance)}</strong>
                  </div>
                  ${analysis.budgetImpactPercent !== null ? `
                    <div style="display:flex;justify-content:space-between;">
                      <span>Impacto no orçamento mensal:</span><strong>${analysis.budgetImpactPercent}%</strong>
                    </div>
                  ` : ''}
                </div>
                <div class="badge ${analysis.recommendation === 'viavel' ? 'badge-success' : analysis.recommendation === 'cautela' ? 'badge-warning' : 'badge-danger'}" style="padding:10px 12px;border-radius:10px;">
                  ${escapeHtml(analysis.message)}
                </div>
                ${analysis.cheaperAlternatives?.length ? `
                  <div>
                    <strong style="font-size:13px;">Alternativas mais econômicas encontradas:</strong>
                    <div style="display:grid;gap:8px;margin-top:8px;">
                      ${analysis.cheaperAlternatives.map((alt) => `
                        <a href="${escapeHtml(alt.permalink)}" target="_blank" rel="noopener noreferrer" class="card" style="padding:10px;display:flex;justify-content:space-between;align-items:center;">
                          <span style="font-size:12.5px;max-width:70%;">${escapeHtml(alt.title)}</span>
                          <strong style="color:var(--accent-primary);">${formatBRL(alt.price)}</strong>
                        </a>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}
                <div style="display:flex;justify-content:flex-end;gap:10px;">
                  <button type="button" class="btn btn-secondary" data-close-modal>Fechar</button>
                  <a href="${escapeHtml(item.permalink)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Ver no Mercado Livre</a>
                </div>
              </div>
            `
          });
        } catch (err) {
          modalError('Erro na análise', err.message);
        }
      });
    });
  }

  render();
}
