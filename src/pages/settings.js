import { escapeHtml } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalConfirmLogout } from '../utils/modals.js';
import { logoutUser } from '../services/firebase.js';

export function renderSettingsPage(container, state, actions) {
  const { userProfile, theme, hideValues } = state;

  container.innerHTML = `
    <div style="display:grid;gap:18px;max-width:720px;">
      <div class="card">
        <div class="card-header"><h3 class="card-title">Perfil da Conta</h3></div>
        <div class="form-grid">
          <div><span class="form-label">Nome:</span> <strong>${escapeHtml(userProfile?.name || 'Usuário')}</strong></div>
          <div><span class="form-label">E-mail:</span> <strong>${escapeHtml(userProfile?.email || state.user?.email)}</strong></div>
          <div><span class="form-label">Plano:</span> <span class="badge ${userProfile?.plan === 'pro' ? 'badge-success' : 'badge-neutral'}">${userProfile?.plan === 'pro' ? 'DS Finance Pro' : 'DS Finance Free'}</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Preferências da Interface</h3></div>
        <div style="display:grid;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div>
              <strong>Tema da plataforma</strong>
              <p class="card-subtitle">Alterne entre tema escuro e tema claro</p>
            </div>
            <button type="button" class="btn btn-secondary" id="set-theme-btn">
              <i data-lucide="${theme === 'dark' ? 'sun' : 'moon'}"></i>
              <span>${theme === 'dark' ? 'Mudar para Claro' : 'Mudar para Escuro'}</span>
            </button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div>
              <strong>Ocultar valores financeiros</strong>
              <p class="card-subtitle">Modo de privacidade para telas públicas</p>
            </div>
            <button type="button" class="btn btn-secondary" id="set-hide-btn">
              <i data-lucide="${hideValues ? 'eye' : 'eye-off'}"></i>
              <span>${hideValues ? 'Mostrar valores' : 'Ocultar valores'}</span>
            </button>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Sessão</h3></div>
        <button type="button" class="btn btn-danger" id="set-logout-btn">
          <i data-lucide="log-out"></i>
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  `;

  hydrateIcons(container);

  container.querySelector('#set-theme-btn').addEventListener('click', actions.toggleTheme);
  container.querySelector('#set-hide-btn').addEventListener('click', actions.toggleHideValues);
  container.querySelector('#set-logout-btn').addEventListener('click', async () => {
    if (await modalConfirmLogout()) {
      await logoutUser();
    }
  });
}
