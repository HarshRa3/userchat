import fs from 'fs';
import path from 'path';
import admin, { ServiceAccount } from 'firebase-admin';
import { Firestore } from 'firebase-admin/firestore';
import env from './env';
import { HttpError } from '../utils/error';

export const COLLECTIONS = Object.freeze({
  CHATS: 'chats',
  MESSAGES: 'messages',
  READ_RECEIPTS: 'readReceipts',
  LAST_SEEN: 'lastSeen',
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
 * Return the Firestore instance or throw a 503 HttpError if unconfigured.
 */
export const requireFirestore = (): Firestore => {
  const firestore = getFirestore();
  if (!firestore) {
    throw new HttpError(503, 'Firebase Firestore is not configured');
  }
  return firestore;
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
