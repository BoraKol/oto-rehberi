import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { resolveFirebaseConfig } from './firebaseConfigResolver';

const hasViteEnv = typeof import.meta !== 'undefined' && Boolean(import.meta.env);

const resolvedConfig = resolveFirebaseConfig(
  hasViteEnv
    ? {
        VITE_FIREBASE_API_KEY: import.meta.env.VITE_FIREBASE_API_KEY,
        VITE_FIREBASE_AUTH_DOMAIN: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        VITE_FIREBASE_PROJECT_ID: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        VITE_FIREBASE_STORAGE_BUCKET: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
        VITE_FIREBASE_MESSAGING_SENDER_ID: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        VITE_FIREBASE_APP_ID: import.meta.env.VITE_FIREBASE_APP_ID,
        VITE_FIREBASE_DATABASE_ID: import.meta.env.VITE_FIREBASE_DATABASE_ID,
      }
    : {},
);

export const isFirebaseConfigured = Boolean(resolvedConfig);

/**
 * Firebase Storage requires the Blaze plan; by default OtoKarne runs 100% free on the Spark plan
 * using progressive client-side compressed inline receipts stored inside each user's own Firestore logs.
 * Set `VITE_FIREBASE_STORAGE_ENABLED=true` only if you have enabled Firebase Storage on Blaze.
 */
export const isCloudStorageEnabled = Boolean(
  resolvedConfig &&
    hasViteEnv &&
    String(import.meta.env.VITE_FIREBASE_STORAGE_ENABLED ?? '').trim().toLowerCase() === 'true',
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let googleProvider: GoogleAuthProvider | null = null;

if (resolvedConfig) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedConfig);
    auth = getAuth(app);
    db = resolvedConfig.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);
    storage = isCloudStorageEnabled ? getStorage(app) : null;
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
  } catch (err) {
    console.error('[OtoKarne] Firebase başlatılamadı (Demo Modu aktif):', err);
    app = null;
    auth = null;
    db = null;
    storage = null;
    googleProvider = null;
  }
}

export { app, auth, db, storage, googleProvider };

const AUTH_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'auth/email-already-in-use':
    'Bu e-posta adresi ile zaten bir hesap kayıtlı. Giriş yapmayı deneyin.',
  'auth/invalid-email': 'Geçerli bir e-posta adresi girin.',
  'auth/weak-password': 'Şifreniz en az 6 karakter uzunluğunda olmalıdır.',
  'auth/user-not-found': 'E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edin.',
  'auth/wrong-password': 'E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edin.',
  'auth/invalid-credential': 'E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edin.',
  'auth/too-many-requests':
    'Çok fazla başarısız deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.',
  'auth/popup-closed-by-user': 'Google giriş penceresi kapatıldı.',
  'auth/popup-blocked': 'Tarayıcınız açılır pencereyi engelledi. İzin verip tekrar deneyin.',
  'auth/operation-not-allowed':
    'E-posta/şifre girişi bu Firebase projesinde henüz etkinleştirilmemiş. Google ile Devam Et veya Demo Modunu kullanabilirsiniz.',
  'auth/network-request-failed':
    'Ağ bağlantısı kurulamadı. İnternet bağlantınızı kontrol edin.',
};

/** Natural Turkish error translator for Firebase Authentication error codes. */
export function translateFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  return (
    AUTH_ERROR_MESSAGES[code] ??
    'Kimlik doğrulama sırasında bir hata oluştu. Lütfen tekrar deneyin.'
  );
}
