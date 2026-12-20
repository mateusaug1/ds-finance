import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { db } from './firebase.js';

export const INCOME_CATEGORIES = [
  'Salário',
  'Freelance',
  'Vendas',
  'Investimentos',
  'Outras receitas'
];

export const EXPENSE_CATEGORIES = [
  'Alimentação',
  'Transporte',
  'Moradia',
  'Educação',
  'Saúde',
  'Assinaturas',
  'Lazer',
  'Tecnologia',
  'Outros'
];

export const PAYMENT_METHODS = [
  'Pix',
  'Cartão de Crédito',
  'Cartão de Débito',
  'Dinheiro',
  'Transferência Bancária',
  'Boleto'
];

async function listUserCollection(colName, userId) {
  if (!db || !userId) return [];
  const q = query(collection(db, colName), where('userId', '==', userId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listTransactions(userId) {
  const items = await listUserCollection('transactions', userId);
  return items.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
}

export async function saveTransaction(userId, data, existingId = null) {
  const payload = {
    userId,
    type: data.type === 'income' ? 'income' : 'expense',
    category: data.category,
    amount: Number(data.amount) || 0,
    description: data.description || '',
    date: data.date,
    recurrence: data.recurrence || 'unica',
    paymentMethod: data.paymentMethod || 'Pix',
    status: data.status || 'pago',
    updatedAt: serverTimestamp()
  };

  if (existingId) {
    await updateDoc(doc(db, 'transactions', existingId), payload);
    return existingId;
  }

  const ref = await addDoc(collection(db, 'transactions'), {
    ...payload,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function removeTransaction(id) {
  await deleteDoc(doc(db, 'transactions', id));
}

export async function listBudgets(userId) {
  return listUserCollection('budgets', userId);
}

export async function saveBudget(userId, data, existingId = null) {
  const payload = {
    userId,
    category: data.category || 'Geral',
    limit: Number(data.limit) || 0,
    month: data.month || '',
    alertThreshold: Number(data.alertThreshold) || 80,
    updatedAt: serverTimestamp()
  };
  if (existingId) {
    await updateDoc(doc(db, 'budgets', existingId), payload);
    return existingId;
  }
  const ref = await addDoc(collection(db, 'budgets'), { ...payload, createdAt: serverTimestamp() });
  return ref.id;
}

export async function removeBudget(id) {
  await deleteDoc(doc(db, 'budgets', id));
}

export async function listGoals(userId) {
  return listUserCollection('goals', userId);
}

export async function saveGoal(userId, data, existingId = null) {
  const payload = {
    userId,
    title: data.title,
    targetAmount: Number(data.targetAmount) || 0,
    currentAmount: Number(data.currentAmount) || 0,
    deadline: data.deadline || '',
    updatedAt: serverTimestamp()
  };
  if (existingId) {
    await updateDoc(doc(db, 'goals', existingId), payload);
    return existingId;
  }
  const ref = await addDoc(collection(db, 'goals'), { ...payload, createdAt: serverTimestamp() });
  return ref.id;
}

export async function removeGoal(id) {
  await deleteDoc(doc(db, 'goals', id));
}

export async function listAiConversations(userId) {
  const items = await listUserCollection('ai_conversations', userId);
  return items.sort((a, b) => String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || '')));
}

export async function createAiConversation(userId, title) {
  const nowIso = new Date().toISOString();
  const ref = await addDoc(collection(db, 'ai_conversations'), {
    userId,
    title: title || 'Nova conversa',
    updatedAtIso: nowIso,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return { id: ref.id, userId, title: title || 'Nova conversa', updatedAtIso: nowIso };
}

export async function listAiMessages(userId, conversationId) {
  if (!db || !userId || !conversationId) return [];
  const q = query(
    collection(db, 'ai_messages'),
    where('userId', '==', userId),
    where('conversationId', '==', conversationId)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || '')));
}

export async function addAiMessage(userId, conversationId, role, content) {
  const createdAtIso = new Date().toISOString();
  await addDoc(collection(db, 'ai_messages'), {
    userId,
    conversationId,
    role,
    content,
    createdAtIso,
    createdAt: serverTimestamp()
  });
  await updateDoc(doc(db, 'ai_conversations', conversationId), {
    updatedAtIso: createdAtIso,
    updatedAt: serverTimestamp()
  });
}

export async function listShoppingFavorites(userId) {
  return listUserCollection('shopping_favorites', userId);
}

export async function addShoppingFavorite(userId, product) {
  const ref = await addDoc(collection(db, 'shopping_favorites'), {
    userId,
    productId: product.id,
    title: product.title,
    price: Number(product.price) || 0,
    thumbnail: product.thumbnail || '',
    permalink: product.permalink || '',
    createdAtIso: new Date().toISOString(),
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function removeShoppingFavorite(id) {
  await deleteDoc(doc(db, 'shopping_favorites', id));
}

export async function listShoppingHistory(userId) {
  const items = await listUserCollection('shopping_history', userId);
  return items.sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || ''))).slice(0, 12);
}

export async function addShoppingHistory(userId, queryText) {
  await addDoc(collection(db, 'shopping_history'), {
    userId,
    query: queryText,
    createdAtIso: new Date().toISOString(),
    createdAt: serverTimestamp()
  });
}
