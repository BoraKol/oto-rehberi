export interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseEnvSource {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_STORAGE_BUCKET?: string;
  VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_FIREBASE_DATABASE_ID?: string;
}

const PLACEHOLDER_PATTERN = /^(YOUR_|MY_|REPLACE_|EXAMPLE_)/i;

function cleanValue(raw?: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || PLACEHOLDER_PATTERN.test(trimmed)) {
    return '';
  }
  return trimmed;
}

export function normalizeDatabaseId(rawId?: string): string | undefined {
  const trimmed = cleanValue(rawId);
  if (!trimmed || trimmed === 'default' || trimmed === '(default)') {
    return undefined;
  }
  return trimmed;
}

/**
 * Resolves Firebase Web SDK configuration strictly from `.env` (`VITE_FIREBASE_*`).
 * Returns `null` when required credentials are absent so the app cleanly activates Demo Mode.
 */
export function resolveFirebaseConfig(env: FirebaseEnvSource): FirebaseResolvedConfig | null {
  const apiKey = cleanValue(env.VITE_FIREBASE_API_KEY);
  const projectId = cleanValue(env.VITE_FIREBASE_PROJECT_ID);

  if (!apiKey || !projectId) {
    return null;
  }

  return {
    apiKey,
    authDomain: cleanValue(env.VITE_FIREBASE_AUTH_DOMAIN) || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket:
      cleanValue(env.VITE_FIREBASE_STORAGE_BUCKET) || `${projectId}.firebasestorage.app`,
    messagingSenderId: cleanValue(env.VITE_FIREBASE_MESSAGING_SENDER_ID),
    appId: cleanValue(env.VITE_FIREBASE_APP_ID),
    firestoreDatabaseId: normalizeDatabaseId(env.VITE_FIREBASE_DATABASE_ID),
  };
}
