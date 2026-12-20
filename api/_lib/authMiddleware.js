import { getFirebaseAdmin } from './firebaseAdmin.js';
import { sendJson } from './validation.js';

function getAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function authenticateRequest(req, res) {
  const authHeader = req.headers.authorization || req.headers.Authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    sendJson(res, 401, { error: 'Token de autenticação ausente.' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    sendJson(res, 401, { error: 'Token de autenticação inválido.' });
    return null;
  }

  const { auth, db, error } = getFirebaseAdmin();
  if (error || !auth || !db) {
    sendJson(res, 503, {
      error: 'Serviço de autenticação indisponível no servidor.',
      details: error?.message || 'Firebase Admin não configurado.'
    });
    return null;
  }

  try {
    const decoded = await auth.verifyIdToken(token);
    const userRef = db.collection('users').doc(decoded.uid);
    const userSnap = await userRef.get();
    const userData = userSnap.exists ? userSnap.data() : {};

    const email = (decoded.email || userData.email || '').toLowerCase();
    const adminEmails = getAdminEmails();
    const isAdmin =
      userData.role === 'admin' ||
      decoded.admin === true ||
      (email && adminEmails.includes(email));

    const subscriptionStatus = userData.subscriptionStatus || (userData.plan === 'pro' ? 'active' : 'inactive');
    const plan = userData.plan === 'pro' && subscriptionStatus === 'active'
      ? 'pro'
      : 'free';

    return {
      uid: decoded.uid,
      email,
      name: userData.name || decoded.name || 'Usuário',
      role: isAdmin ? 'admin' : 'user',
      isAdmin,
      plan,
      subscriptionStatus,
      db
    };
  } catch (err) {
    sendJson(res, 401, { error: 'Sessão expirada ou token inválido.' });
    return null;
  }
}

export async function requireAdmin(req, res) {
  const user = await authenticateRequest(req, res);
  if (!user) return null;
  if (!user.isAdmin) {
    sendJson(res, 403, { error: 'Acesso restrito a administradores autorizados.' });
    return null;
  }
  return user;
}

export function requireProPlan(user, res) {
  if (user.plan !== 'pro' && !user.isAdmin) {
    sendJson(res, 403, {
      error: 'Recurso exclusivo do plano DS Finance Pro (R$ 9,90/mês).',
      code: 'PRO_REQUIRED'
    });
    return false;
  }
  return true;
}
