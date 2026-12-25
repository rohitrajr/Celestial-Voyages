import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export const AUTHORIZED_ADMIN_EMAIL = 'rr9831204@gmail.com';

const rawConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined,
};

const databaseId = (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim();

export const isFirebaseConfigured = Boolean(
  rawConfig.apiKey &&
    rawConfig.authDomain &&
    rawConfig.projectId &&
    rawConfig.appId
);

export const firebaseProjectId = rawConfig.projectId ?? '';
export const firebaseDatabaseId =
  databaseId && databaseId !== '(default)' ? databaseId : '(default)';

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  appInstance = getApps().length ? getApps()[0] : initializeApp(rawConfig);
  authInstance = getAuth(appInstance);
  dbInstance =
    databaseId && databaseId !== '(default)'
      ? getFirestore(appInstance, databaseId)
      : getFirestore(appInstance);
}

export const firebaseApp = appInstance;
export const auth = authInstance;
export const db = dbInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function formatFirestoreErrorMessage(
  error: unknown,
  operationType: OperationType,
  path: string | null
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error);
  const codePrefix = code ? `[${code}] ` : '';
  const target = `project: ${firebaseProjectId || 'unset'}, db: ${firebaseDatabaseId}`;
  return `Firestore ${operationType} failed at ${path ?? 'unknown'} (${target}): ${codePrefix}${rawMessage}`;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : undefined;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', { code, projectId: firebaseProjectId, databaseId: firebaseDatabaseId, ...errInfo });
  throw new Error(formatFirestoreErrorMessage(error, operationType, path));
}

export async function testConnection(): Promise<{ ok: boolean; error?: string }> {
  if (!db) {
    return { ok: false, error: 'Firebase client environment variables are not configured yet.' };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, error: 'Firestore client appears offline. Verify Firebase configuration.' };
    }
    // Permission denied on unauthenticated boot is expected when rules protect /test/connection
    return { ok: true };
  }
}
