/**
 * Firebase app initialization only (no auth/firestore)
 * Keeps the base bundle slim; auth/firestore are loaded separately.
 */

import { initializeApp, FirebaseApp, getApps } from 'firebase/app';
import { env, validateEnv } from '../config/env';

const runningInNode = typeof window === 'undefined';
const envValid = validateEnv();

if (!envValid) {
  if (runningInNode) {
    console.warn('[lib/firebase] Skipping initialization in Node due to missing Firebase config.');
  } else {
    throw new Error('Missing Firebase configuration');
  }
}

const firebaseConfig = {
  apiKey: env.firebase.apiKey,
  authDomain: env.firebase.authDomain,
  projectId: env.firebase.projectId,
  storageBucket: env.firebase.storageBucket,
  messagingSenderId: env.firebase.messagingSenderId,
  appId: env.firebase.appId,
};

let app: FirebaseApp | null = null;

if (envValid) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  } catch (error) {
    console.error('[lib/firebase] Initialization failed:', error);
    throw error;
  }
}

export { app };
