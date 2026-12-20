import { apiRequest } from '../services/api.js';
import {
  addAiMessage,
  createAiConversation,
  listAiConversations,
  listAiMessages
} from '../services/firestore.js';
import { escapeHtml, formatSimpleMarkdown } from '../utils/format.js';
import { hydrateIcons } from '../utils/icons.js';
import { modalError, modalUpgradePro } from '../utils/modals.js';

const SUGGESTIONS = [
  'Resuma minhas despesas deste mês',
  'Quais categorias têm maior gasto?',
  'Como posso economizar para minhas metas?',
  'Crie um relatório resumido da minha saúde financeira'
];

export async function renderAiPage(container, state, actions) {
  let conversations = await listAiConversations(state.user.uid).catch(() => []);
  let activeConvId = conversations[0]?.id || null;
  let messages = activeConvId ? await listAiMessages(state.user.uid, activeConvId).catch(() => []) : [];
  let loading = false;

  async function loadMessages(convId) {
    activeConvId = convId;
    messages = convId ? await listAiMessages(state.user.uid, convId).catch(() => []) : [];
    render();
  }

  function render() {
    container.innerHTML = `
      <div class="ai-layout">
        <div class="card ai-sidebar">
          <button type="button" class="btn btn-primary" id="ai-new-conv" style="width:100%;">
            <i data-lucide="plus"></i>
            <span>Nova conversa</span>
          </button>
          <div class="ai-conv-list">
            ${conversations.length === 0 ? `
              <p class="card-subtitle" style="padding:10px;">Nenhuma conversa ainda.</p>
            ` : conversations.map((c) => `
              <button type="button" class="ai-conv-item ${c.id === activeConvId ? 'active' : ''}" data-conv-id="${c.id}">
                <div style="display:flex;align-items:center;gap:8px;">
                  <i data-lucide="message-square" style="width:15px;height:15px;flex-shrink:0;"></i>
                  <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(c.title)}</span>
                </div>
              </button>
            `).join('')}
          </div>
        </div>

        <div class="card ai-chat-panel" style="padding:0;">
          <div style="padding:14px 18px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:10px;">
              <i data-lucide="bot" style="color:var(--accent-primary);"></i>
              <div>
                <strong style="font-size:15px;">DS AI — Assistente Financeiro</strong>
                <span class="card-subtitle" style="display:block;">Conectado aos seus dados autorizados no Firestore</span>
              </div>
            </div>
            <span class="badge badge-neutral">${(state.userProfile?.role === 'admin' || state.userProfile?.isAdmin || (state.userProfile?.plan === 'pro' && state.userProfile?.subscriptionStatus === 'active')) ? 'Plano Pro' : 'Plano Free'}</span>
          </div>

          <div class="ai-messages" id="ai-messages-box">
            ${messages.length === 0 ? `
              <div class="empty-state" style="margin:auto;">
                <i data-lucide="sparkles"></i>
                <strong>Olá, ${escapeHtml(state.userProfile?.name || 'investidor')}</strong>
                <p>Pergunte sobre suas despesas, receitas, metas ou peça um plano de economia.</p>
              </div>
            ` : messages.map((m) => `
              <div class="ai-bubble ${m.role === 'user' ? 'user' : 'assistant'}">
                ${m.role === 'user' ? escapeHtml(m.content) : formatSimpleMarkdown(m.content)}
              </div>
            `).join('')}
            ${loading ? `
              <div class="ai-bubble assistant" style="display:flex;align-items:center;gap:8px;">
                <i data-lucide="loader-2" class="spin"></i>
                <span>DS AI está analisando seus dados...</span>
              </div>
            ` : ''}
          </div>

          <div class="ai-suggestions">
            ${SUGGESTIONS.map((s) => `<button type="button" class="ai-chip" data-ai-suggest="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}
          </div>

          <form id="ai-chat-form" class="ai-input-bar">
            <input type="text" id="ai-prompt-input" class="form-control" placeholder="Pergunte qualquer coisa sobre suas finanças..." ${loading ? 'disabled' : ''} required />
            <button type="submit" class="btn btn-primary" ${loading ? 'disabled' : ''}>
              <i data-lucide="send"></i>
              <span>Enviar</span>
            </button>
          </form>
        </div>
      </div>
    `;

    hydrateIcons(container);
    const box = container.querySelector('#ai-messages-box');
    if (box) box.scrollTop = box.scrollHeight;

    container.querySelector('#ai-new-conv').addEventListener('click', async () => {
      const created = await createAiConversation(state.user.uid, 'Nova análise financeira');
      conversations = [created, ...conversations];
      await loadMessages(created.id);
    });

    container.querySelectorAll('[data-conv-id]').forEach((btn) => {
      btn.addEventListener('click', () => loadMessages(btn.dataset.convId));
    });

    container.querySelectorAll('[data-ai-suggest]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = container.querySelector('#ai-prompt-input');
        input.value = btn.dataset.aiSuggest;
        container.querySelector('#ai-chat-form').requestSubmit();
      });
    });

    container.querySelector('#ai-chat-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = container.querySelector('#ai-prompt-input');
      const text = input.value.trim();
      if (!text || loading) return;

      if (!activeConvId) {
        const created = await createAiConversation(state.user.uid, text.slice(0, 40));
        conversations = [created, ...conversations];
        activeConvId = created.id;
      }

      const historySnapshot = messages.slice(-10).map((m) => ({ role: m.role, content: m.content }));
      messages.push({ role: 'user', content: text });
      loading = true;
      render();

      try {
        await addAiMessage(state.user.uid, activeConvId, 'user', text);
        const res = await apiRequest('/ai/chat', {
          method: 'POST',
          body: JSON.stringify({ message: text, history: historySnapshot })
        });
        await addAiMessage(state.user.uid, activeConvId, 'assistant', res.reply);
        messages.push({ role: 'assistant', content: res.reply });
      } catch (err) {
        if (err.code === 'PRO_REQUIRED') {
          modalUpgradePro(err.message, () => actions.navigate('plans'));
        } else {
          modalError('Erro no DS AI', err.message);
        }
      } finally {
        loading = false;
        render();
      }
    });
  }

  render();
}
