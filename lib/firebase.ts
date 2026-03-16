/**
 * Centralized Firebase configuration and initialization
 * This module provides a clean abstraction over Firebase services
 */

import { initializeApp, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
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
    appId: env.firebase.appId
};

// Initialize Firebase
let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (envValid) {
    try {
        app = initializeApp(firebaseConfig);
        auth = getAuth(app);
        db = getFirestore(app);
    } catch (error) {
        console.error('[lib/firebase] Initialization failed:', error);
        throw error;
    }
}

export { app, auth, db };
