import {
  isFirebaseConfigured,
  loginWithEmail,
  loginWithGoogle,
  registerWithEmail,
  resetPassword
} from '../services/firebase.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalError, modalSuccess, modalWelcome, openCustomModal, showToast } from '../utils/modals.js';

function formatAuthError(err) {
  const code = err?.code || '';
  const map = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'Nenhuma conta encontrada com este e-mail.',
    'auth/wrong-password': 'Senha incorreta.',
    'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
    'auth/weak-password': 'A senha deve ter pelo menos 6 caracteres.',
    'auth/invalid-email': 'Formato de e-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Aguarde alguns minutos.',
    'auth/popup-closed-by-user': 'Login com Google cancelado.'
  };
  return map[code] || err?.message || 'Erro ao autenticar.';
}

export function renderAuthPage(container) {
  const configured = isFirebaseConfigured();
  let mode = 'login';

  function render() {
    container.innerHTML = `
      <div class="auth-page">
        <aside class="auth-hero">
          <div style="display:flex;align-items:center;gap:12px;">
            <div class="brand-mark"><img src="/logo-ds.png" alt="DS Finance" /></div>
            <div>
              <strong style="font-size:18px;letter-spacing:-0.02em;">DS Finance</strong>
              <span style="display:block;font-size:12px;color:rgba(247,248,245,0.6);">Marca DS • V2</span>
            </div>
          </div>

          <div class="auth-hero-headline">
            <h1>Controle seu dinheiro. Organize seu futuro.</h1>
            <p>Gestão financeira pessoal de nível profissional com inteligência artificial configurável, planejamento estratégico e análise inteligente de compras.</p>
            <div class="auth-feature-list">
              <div class="auth-feature-item">
                <i data-lucide="layout-dashboard"></i>
                <span>Dashboard em tempo real com gráficos e metas</span>
              </div>
              <div class="auth-feature-item">
                <i data-lucide="bot"></i>
                <span>DS AI integrada aos seus dados financeiros</span>
              </div>
              <div class="auth-feature-item">
                <i data-lucide="shopping-bag"></i>
                <span>DS Shopping com Compra Inteligente via Mercado Livre</span>
              </div>
              <div class="auth-feature-item">
                <i data-lucide="shield-check"></i>
                <span>Autenticação Firebase e isolamento total por usuário</span>
              </div>
            </div>
          </div>

          <div style="font-size:12.5px;color:rgba(247,248,245,0.5);">
            DS Finance V2 — Plataforma de Finanças Pessoais
          </div>
        </aside>

        <main class="auth-form-panel">
          <div class="card auth-card">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
              <div>
                <h2 style="margin:0;font-size:22px;letter-spacing:-0.02em;">${mode === 'login' ? 'Entrar no DS Finance' : 'Criar conta gratuita'}</h2>
                <p class="card-subtitle">Controle seu dinheiro. Organize seu futuro.</p>
              </div>
              <div class="brand-mark"><img src="/logo-ds.png" alt="DS Finance" /></div>
            </div>

            ${!configured ? `
              <div class="card" style="background:var(--color-warning-soft);border-color:var(--color-warning);margin-bottom:18px;padding:12px 14px;">
                <div style="display:flex;gap:10px;align-items:flex-start;font-size:12.5px;">
                  <i data-lucide="alert-triangle" style="width:18px;height:18px;color:var(--color-warning);flex-shrink:0;"></i>
                  <div>
                    <strong>Firebase Web SDK não configurado</strong>
                    <p style="margin:4px 0 0;color:var(--text-secondary);">Configure as variáveis <code>VITE_FIREBASE_*</code> na Vercel ou em <code>.env.local</code> para habilitar o login.</p>
                  </div>
                </div>
              </div>
            ` : ''}

            <div class="auth-tabs">
              <button type="button" class="auth-tab ${mode === 'login' ? 'active' : ''}" data-auth-mode="login">Entrar</button>
              <button type="button" class="auth-tab ${mode === 'register' ? 'active' : ''}" data-auth-mode="register">Cadastrar</button>
            </div>

            <form id="auth-form" class="form-grid">
              ${mode === 'register' ? `
                <div class="form-group">
                  <label class="form-label">Nome completo</label>
                  <input type="text" name="name" class="form-control" required minlength="2" placeholder="Seu nome completo" />
                </div>
              ` : ''}

              <div class="form-group">
                <label class="form-label">E-mail</label>
                <input type="email" name="email" class="form-control" required placeholder="voce@exemplo.com" />
              </div>

              <div class="form-group">
                <label class="form-label">Senha</label>
                <div class="password-wrap">
                  <input type="password" name="password" class="form-control" required minlength="6" placeholder="Mínimo 6 caracteres" />
                  <button type="button" class="password-toggle-btn" data-toggle-pass aria-label="Mostrar senha">
                    <i data-lucide="eye"></i>
                  </button>
                </div>
              </div>

              ${mode === 'register' ? `
                <div class="form-group">
                  <label class="form-label">Confirmação de senha</label>
                  <div class="password-wrap">
                    <input type="password" name="confirmPassword" class="form-control" required minlength="6" placeholder="Repita a senha" />
                    <button type="button" class="password-toggle-btn" data-toggle-pass aria-label="Mostrar confirmação de senha">
                      <i data-lucide="eye"></i>
                    </button>
                  </div>
                </div>
                <label style="display:flex;align-items:flex-start;gap:8px;font-size:12.5px;color:var(--text-secondary);cursor:pointer;">
                  <input type="checkbox" name="terms" required style="margin-top:3px;" />
                  <span>Aceito os <button type="button" id="open-terms-btn" style="background:none;border:none;padding:0;color:var(--accent-primary);cursor:pointer;font-weight:600;">Termos de Uso e Política de Privacidade</button> do DS Finance.</span>
                </label>
              ` : `
                <div style="display:flex;justify-content:flex-end;">
                  <button type="button" id="forgot-password-btn" class="btn-ghost" style="border:none;font-size:12.5px;cursor:pointer;padding:2px 4px;">Esqueceu a senha?</button>
                </div>
              `}

              <button type="submit" class="btn btn-primary" style="width:100%;margin-top:4px;" id="auth-submit-btn">
                <i data-lucide="${mode === 'login' ? 'log-in' : 'user-plus'}"></i>
                <span>${mode === 'login' ? 'Entrar na conta' : 'Criar conta gratuita'}</span>
              </button>
            </form>

            <div class="divider-or">ou</div>

            <button type="button" id="google-login-btn" class="btn btn-secondary" style="width:100%;">
              <i data-lucide="chrome"></i>
              <span>Entrar com Google</span>
            </button>
          </div>
        </main>
      </div>
    `;

    hydrateIcons(container);

    container.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = btn.parentElement.querySelector('input');
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.innerHTML = `<i data-lucide="${showing ? 'eye' : 'eye-off'}"></i>`;
        hydrateIcons(btn);
      });
    });

    container.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.authMode;
        render();
      });
    });

    const termsBtn = container.querySelector('#open-terms-btn');
    if (termsBtn) {
      termsBtn.addEventListener('click', () => {
        openCustomModal({
          title: 'Termos de Uso — DS Finance',
          bodyHtml: `
            <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.6;">
              Ao utilizar o DS Finance, seus dados financeiros são armazenados de forma isolada no Cloud Firestore vinculados exclusivamente ao seu identificador de usuário. Não vendemos nem compartilhamos suas informações financeiras com terceiros.
            </p>
            <div style="display:flex;justify-content:flex-end;margin-top:14px;">
              <button type="button" class="btn btn-primary" data-close-modal>Entendido</button>
            </div>
          `
        });
      });
    }

    const forgotBtn = container.querySelector('#forgot-password-btn');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', () => {
        openCustomModal({
          title: 'Recuperar senha',
          bodyHtml: `
            <form id="reset-pass-form" class="form-grid">
              <div class="form-group">
                <label class="form-label">Informe seu e-mail cadastrado</label>
                <input type="email" name="email" class="form-control" required placeholder="voce@exemplo.com" />
              </div>
              <div style="display:flex;justify-content:flex-end;gap:10px;">
                <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
                <button type="submit" class="btn btn-primary">Enviar link</button>
              </div>
            </form>
          `,
          onMount(modalEl, close) {
            modalEl.querySelector('#reset-pass-form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const email = new FormData(e.currentTarget).get('email');
              try {
                await resetPassword(String(email));
                close();
                await modalSuccess('E-mail enviado', 'Verifique sua caixa de entrada para redefinir sua senha.');
              } catch (err) {
                modalError('Erro ao enviar e-mail', err.message);
              }
            });
          }
        });
      });
    }

    container.querySelector('#auth-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      const submitBtn = container.querySelector('#auth-submit-btn');
      submitBtn.disabled = true;

      try {
        if (mode === 'register') {
          const name = String(fd.get('name') || '').trim();
          const confirmPassword = String(fd.get('confirmPassword') || '');
          if (password !== confirmPassword) {
            throw new Error('As senhas informadas não coincidem.');
          }
          const { profile } = await registerWithEmail({ name, email, password });
          if (profile?.isNewUser) await modalWelcome(name);
          else showToast('Conta criada com sucesso!');
        } else {
          await loginWithEmail(email, password);
          showToast('Login realizado com sucesso!');
        }
      } catch (err) {
        modalError('Falha na autenticação', formatAuthError(err));
      } finally {
        submitBtn.disabled = false;
      }
    });

    container.querySelector('#google-login-btn').addEventListener('click', async () => {
      try {
        const { user, profile } = await loginWithGoogle();
        if (profile?.isNewUser) {
          await modalWelcome(user.displayName || 'Usuário');
        } else {
          showToast('Bem-vindo de volta!');
        }
      } catch (err) {
        modalError('Erro no login com Google', formatAuthError(err));
      }
    });
  }

  render();
}
