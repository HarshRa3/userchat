import fs from 'fs';
import path from 'path';
import admin, { ServiceAccount } from 'firebase-admin';
import { Firestore } from 'firebase-admin/firestore';
import env from './env';

export const COLLECTIONS = Object.freeze({
  MESSAGES: 'messages',
  READ_RECEIPTS: 'read_receipts',
});

let firestoreInstance: Firestore | null = null;

const hasInlineCredentials = (): boolean =>
  Boolean(env.firebase.projectId && env.firebase.clientEmail && env.firebase.privateKey);

export const isFirebaseConfigured = (): boolean =>
  Boolean(
    env.firebase.serviceAccountPath ||
      hasInlineCredentials() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS
  );

const buildCredential = (): admin.credential.Credential | null => {
  if (env.firebase.serviceAccountPath) {
    const resolvedPath = path.resolve(process.cwd(), env.firebase.serviceAccountPath);
    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Firebase service account file not found at: ${resolvedPath}`);
    }
    const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, 'utf8')) as ServiceAccount;
    return admin.credential.cert(serviceAccount);
  }

  if (hasInlineCredentials()) {
    return admin.credential.cert({
      projectId: env.firebase.projectId,
      clientEmail: env.firebase.clientEmail,
      privateKey: env.firebase.privateKey,
    });
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return admin.credential.applicationDefault();
  }

  return null;
};

/**
 * Lazily initialize Firebase Admin and return the Firestore instance,
 * or null when Firebase credentials are not configured.
 */
export const getFirestore = (): Firestore | null => {
  if (firestoreInstance) {
    return firestoreInstance;
  }

  if (!isFirebaseConfigured()) {
    return null;
  }

  if (admin.apps.length === 0) {
    const credential = buildCredential();
    if (!credential) {
      return null;
    }
    admin.initializeApp({
      credential,
      ...(env.firebase.projectId ? { projectId: env.firebase.projectId } : {}),
    });
  }

  firestoreInstance = admin.firestore();
  return firestoreInstance;
};

/**
 * Verify Firestore connectivity.
 */
export const testFirestoreConnection = async (): Promise<{ configured: boolean }> => {
  const firestore = getFirestore();
  if (!firestore) {
    return { configured: false };
  }

  await firestore.listCollections();
  return { configured: true };
};

export { admin };
