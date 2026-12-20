import { auth } from './firebase.js';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function getAuthHeaders() {
  const user = auth?.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(await getAuthHeaders()),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: 'Resposta inválida do servidor.' };
  }

  if (!response.ok) {
    const err = new Error(data.error || `Erro HTTP ${response.status}`);
    err.status = response.status;
    err.code = data.code || null;
    throw err;
  }

  return data;
}
