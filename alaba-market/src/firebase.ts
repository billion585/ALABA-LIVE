/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * FIREBASE CLIENT SDK INITIALIZATION, STARTUP CONNECTION VALIDATION & STRUCTURED ERROR HANDLER
 */

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  enableNetwork,
  Firestore,
  FirestoreSettings,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

function createResilientFirestore(): Firestore {
  try {
    const settings: FirestoreSettings = {
      experimentalAutoDetectLongPolling: true,
      ignoreUndefinedProperties: true,
    };
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createResilientFirestore();
export const auth = getAuth(app);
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function hasValidFirebaseConfig(): boolean {
  return Boolean(
    firebaseConfig?.projectId &&
      firebaseConfig.projectId !== 'remixed-project-id' &&
      firebaseConfig?.apiKey &&
      firebaseConfig?.firestoreDatabaseId
  );
}

async function verifyFirestoreConfigViaRest(): Promise<'CONFIG_VALID' | 'CONFIG_INVALID' | 'NETWORK_UNAVAILABLE'> {
  if (!hasValidFirebaseConfig()) return 'CONFIG_INVALID';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    // 200 (doc exists) or 403 (default-deny security rules enforced) prove the database & config are valid
    if (res.status === 200 || res.status === 403) {
      return 'CONFIG_VALID';
    }
    // 400 (invalid API key) or 404 (missing project/database) indicate a genuine configuration problem
    if (res.status === 400 || res.status === 404) {
      return 'CONFIG_INVALID';
    }
    return 'NETWORK_UNAVAILABLE';
  } catch {
    return 'NETWORK_UNAVAILABLE';
  }
}

async function probeFirestoreServer(): Promise<void> {
  await getDocFromServer(doc(db, 'test', 'connection'));
}

function scheduleReconnectOnOnline(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener(
    'online',
    () => {
      void enableNetwork(db).catch(() => {});
    },
    { once: true }
  );
}

async function testConnection() {
  if (!hasValidFirebaseConfig()) {
    console.error('Please check your Firebase configuration.');
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    scheduleReconnectOnOnline();
    return;
  }

  try {
    await probeFirestoreServer();
  } catch (error) {
    const isOfflineErr =
      error instanceof Error && error.message.includes('the client is offline');
    if (!isOfflineErr) {
      // e.g. permission-denied confirms live Cloud Firestore connectivity and active security rules
      return;
    }

    // Brief backoff before retrying WebChannel connection once initial page load settles
    await new Promise((resolve) => setTimeout(resolve, 2000));
    try {
      await enableNetwork(db);
      await probeFirestoreServer();
      return;
    } catch (retryError) {
      const stillOffline =
        retryError instanceof Error && retryError.message.includes('the client is offline');
      if (!stillOffline) return;

      // Distinguish genuine Firebase misconfiguration from transient client/proxy WebChannel stalls
      const restStatus = await verifyFirestoreConfigViaRest();
      if (restStatus === 'CONFIG_INVALID') {
        console.error('Please check your Firebase configuration.');
      } else {
        scheduleReconnectOnOnline();
      }
    }
  }
}

if (typeof window !== 'undefined') {
  window.setTimeout(() => {
    void testConnection();
  }, 1500);
}
