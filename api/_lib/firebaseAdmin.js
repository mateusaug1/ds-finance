import admin from 'firebase-admin';

let initialized = false;
let initError = null;

function formatPrivateKey(key) {
  if (!key) return '';
  return key.replace(/\\n/g, '\n').replace(/^"|"$/g, '');
}

export function isFirebaseAdminConfigured() {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID &&
    process.env.FIREBASE_CLIENT_EMAIL &&
    process.env.FIREBASE_PRIVATE_KEY
  );
}

export function getFirebaseAdmin() {
  if (initialized) {
    return { admin, auth: admin.auth(), db: admin.firestore(), error: null };
  }

  if (admin.apps.length > 0) {
    initialized = true;
    return { admin, auth: admin.auth(), db: admin.firestore(), error: null };
  }

  if (!isFirebaseAdminConfigured()) {
    initError = new Error(
      'Firebase Admin SDK não configurado. Defina FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY no ambiente.'
    );
    return { admin: null, auth: null, db: null, error: initError };
  }

  try {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: formatPrivateKey(process.env.FIREBASE_PRIVATE_KEY)
      })
    });
    initialized = true;
    initError = null;
    return { admin, auth: admin.auth(), db: admin.firestore(), error: null };
  } catch (err) {
    initError = err;
    return { admin: null, auth: null, db: null, error: err };
  }
}
