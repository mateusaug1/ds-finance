import { updateProfile } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { auth, db, logoutUser, resetPassword } from '../services/firebase.js';
import { escapeHtml } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalConfirmLogout, modalError, modalSuccess, showToast } from '../utils/modals.js';

export function renderSettingsPage(container, state, actions) {
  const { userProfile, theme, hideValues } = state;
  const isAdmin = userProfile?.isAdmin || userProfile?.role === 'admin';
  const currentName = userProfile?.name || state.user?.displayName || 'Usuário';
  const currentEmail = userProfile?.email || state.user?.email || '';

  container.innerHTML = `
    <div style="display:grid;gap:18px;max-width:760px;">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Perfil da Conta</h3>
            <p class="card-subtitle">Gerencie seus dados pessoais e segurança</p>
          </div>
          <span class="badge ${(userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active')) ? 'badge-success' : 'badge-neutral'}">
            ${(userProfile?.role === 'admin' || userProfile?.isAdmin || (userProfile?.plan === 'pro' && userProfile?.subscriptionStatus === 'active')) ? 'DS Finance Pro' : 'DS Finance Free'}
          </span>
        </div>

        <form id="settings-profile-form" class="form-grid">
          <div class="form-grid-2">
            <div class="form-group">
              <label class="form-label">Nome completo</label>
              <input type="text" name="name" class="form-control" required minlength="2" value="${escapeHtml(currentName)}" />
            </div>
            <div class="form-group">
              <label class="form-label">E-mail</label>
              <input type="email" class="form-control" value="${escapeHtml(currentEmail)}" disabled />
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;">
            <button type="button" class="btn btn-secondary" id="set-reset-pass-btn">
              <i data-lucide="key-round"></i>
              <span>Redefinir senha por e-mail</span>
            </button>
            <button type="submit" class="btn btn-primary">
              <i data-lucide="save"></i>
              <span>Salvar nome</span>
            </button>
          </div>
        </form>
      </div>

      <div class="card">
        <div class="card-header"><h3 class="card-title">Preferências da Interface</h3></div>
        <div style="display:grid;gap:14px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <strong>Tema da plataforma</strong>
              <p class="card-subtitle">Alterne entre tema escuro e tema claro</p>
            </div>
            <button type="button" class="btn btn-secondary" id="set-theme-btn">
              <i data-lucide="${theme === 'dark' ? 'sun' : 'moon'}"></i>
              <span>${theme === 'dark' ? 'Mudar para Claro' : 'Mudar para Escuro'}</span>
            </button>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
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
        <div class="card-header">
          <div>
            <h3 class="card-title">Atalhos e Recursos</h3>
            <p class="card-subtitle">Acesse rapidamente os demais módulos da plataforma</p>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" class="btn btn-secondary" data-set-nav="shopping">
            <i data-lucide="shopping-bag"></i>
            <span>DS Shopping</span>
          </button>
          <button type="button" class="btn btn-secondary" data-set-nav="plans">
            <i data-lucide="sparkles"></i>
            <span>Planos e Assinatura</span>
          </button>
          ${isAdmin ? `
            <button type="button" class="btn btn-secondary" data-set-nav="admin">
              <i data-lucide="shield-check"></i>
              <span>Painel Administrativo</span>
            </button>
          ` : ''}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Sessão</h3>
            <p class="card-subtitle">Encerrar acesso com segurança neste dispositivo</p>
          </div>
        </div>
        <button type="button" class="btn btn-danger" id="set-logout-btn">
          <i data-lucide="log-out"></i>
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  `;

  hydrateIcons(container);

  container.querySelector('#settings-profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const newName = String(new FormData(e.currentTarget).get('name') || '').trim();
    if (!newName) return;
    try {
      if (auth?.currentUser) {
        await updateProfile(auth.currentUser, { displayName: newName });
      }
      if (db && state.user?.uid) {
        await updateDoc(doc(db, 'users', state.user.uid), {
          name: newName,
          updatedAt: new Date().toISOString()
        });
      }
      await actions.refreshUserProfile();
      showToast('Nome atualizado com sucesso!');
    } catch (err) {
      modalError('Erro ao atualizar perfil', err.message);
    }
  });

  container.querySelector('#set-reset-pass-btn').addEventListener('click', async () => {
    if (!currentEmail) return;
    try {
      await resetPassword(currentEmail);
      await modalSuccess('E-mail enviado', `Enviamos um link de redefinição de senha para ${currentEmail}.`);
    } catch (err) {
      modalError('Erro ao enviar e-mail', err.message);
    }
  });

  container.querySelector('#set-theme-btn').addEventListener('click', actions.toggleTheme);
  container.querySelector('#set-hide-btn').addEventListener('click', actions.toggleHideValues);

  container.querySelectorAll('[data-set-nav]').forEach((btn) => {
    btn.addEventListener('click', () => actions.navigate(btn.dataset.setNav));
  });

  const startPageSelect = container.querySelector('#set-default-page');
  if (startPageSelect) {
    startPageSelect.addEventListener('change', (e) => {
      localStorage.setItem('ds_start_page', e.target.value);
      showToast('Página inicial padrão atualizada!');
    });
  }

  container.querySelector('#set-logout-btn').addEventListener('click', async () => {
    if (await modalConfirmLogout()) {
      await logoutUser();
    }
  });
}
