import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.appId &&
    !firebaseConfig.apiKey.includes('your_')
  );
}

let app = null;
let auth = null;
let db = null;
let googleProvider = null;

if (isFirebaseConfigured()) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  setPersistence(auth, browserLocalPersistence).catch(() => {});
}

export { auth, db };

export async function ensureUserProfile(user, extra = {}) {
  if (!db || !user) return null;
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    const profile = {
      uid: user.uid,
      name: extra.name || user.displayName || 'Usuário DS',
      email: (user.email || '').toLowerCase(),
      photoURL: user.photoURL || '',
      role: 'user',
      plan: 'free',
      subscriptionStatus: 'active',
      acceptedTermsAt: extra.acceptedTermsAt || new Date().toISOString(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(userRef, profile);
    return { ...profile, isNewUser: true };
  }

  return { ...snap.data(), isNewUser: false };
}

export async function registerWithEmail({ name, email, password }) {
  if (!auth) throw new Error('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_*.');
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  const profile = await ensureUserProfile(cred.user, {
    name,
    acceptedTermsAt: new Date().toISOString()
  });
  return { user: cred.user, profile };
}

export async function loginWithEmail(email, password) {
  if (!auth) throw new Error('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_*.');
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const profile = await ensureUserProfile(cred.user);
  return { user: cred.user, profile };
}

export async function loginWithGoogle() {
  if (!auth || !googleProvider) throw new Error('Firebase não configurado. Verifique as variáveis VITE_FIREBASE_*.');
  const cred = await signInWithPopup(auth, googleProvider);
  const profile = await ensureUserProfile(cred.user);
  return { user: cred.user, profile };
}

export async function resetPassword(email) {
  if (!auth) throw new Error('Firebase não configurado.');
  await sendPasswordResetEmail(auth, email);
}

export async function logoutUser() {
  if (!auth) return;
  await signOut(auth);
}

export function subscribeAuthState(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
