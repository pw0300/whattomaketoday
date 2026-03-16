/**
 * Firebase auth/firestore initialization (split from app init for bundle sizing).
 */

import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { app } from './firebaseApp';

let auth: Auth | null = null;
let db: Firestore | null = null;

if (app) {
  try {
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (error) {
    console.error('[lib/firebase] Service initialization failed:', error);
    throw error;
  }
}

export { auth, db };
