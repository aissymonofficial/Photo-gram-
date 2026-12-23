import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserPopupRedirectResolver,
} from 'firebase/auth';
import { 
  initializeFirestore, 
  getFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager,
  memoryLocalCache,
  setLogLevel
} from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: "AIzaSyBH6OlYSmUuxlV7mR_l9IOUEUIWbqEp730",
  authDomain: "photo-a2213.firebaseapp.com",
  projectId: "photo-a2213",
  storageBucket: "photo-a2213.firebasestorage.app",
  messagingSenderId: "897541907504",
  appId: "1:897541907504:web:61b27e2f17ab9b0a7df9f5",
  measurementId: "G-5T0DXYB9TZ"
};

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Configure durable local persistence synchronously at init time (IndexedDB -> localStorage fallback)
// so authStateReady() never races with an async setPersistence() call on page reloads or iframes.
export const auth = (() => {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
})();

// Silence benign offline/retry logs from appearing as fatal app errors
try {
  setLogLevel('silent');
} catch {}

// Initialize Firestore with robust connectivity settings for iframe & sandbox environments
export const db = (() => {
  try {
    return initializeFirestore(app, {
      experimentalForceLongPolling: true,
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    });
  } catch {
    try {
      return initializeFirestore(app, {
        experimentalForceLongPolling: true,
        localCache: memoryLocalCache()
      });
    } catch {
      return getFirestore(app);
    }
  }
})();

export const googleProvider = new GoogleAuthProvider();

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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
