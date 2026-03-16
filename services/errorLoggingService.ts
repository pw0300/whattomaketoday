import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { auth, db } from './firebaseService';

type ErrorContext = {
  source?: string;
  type?: 'error' | 'unhandledrejection' | 'react';
  componentStack?: string;
  meta?: Record<string, unknown>;
};

type NormalizedError = {
  name: string;
  message: string;
  stack?: string;
};

const MAX_LOGS_PER_SESSION = 10;
let sentCount = 0;

const normalizeError = (err: unknown): NormalizedError => {
  if (err instanceof Error) {
    return {
      name: err.name || 'Error',
      message: err.message || 'Unknown error',
      stack: err.stack,
    };
  }

  if (typeof err === 'string') {
    return { name: 'Error', message: err };
  }

  try {
    return { name: 'Error', message: JSON.stringify(err) };
  } catch {
    return { name: 'Error', message: 'Unknown error' };
  }
};

const buildBasePayload = () => ({
  url: typeof window !== 'undefined' ? window.location.href : '',
  userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  environment: typeof import.meta !== 'undefined' ? import.meta.env.MODE : 'unknown',
  timestamp: Timestamp.now(),
  createdAt: Date.now(),
  uid: auth?.currentUser?.uid || '',
});

export const logClientError = async (err: unknown, context: ErrorContext = {}) => {
  if (!db) return;
  if (sentCount >= MAX_LOGS_PER_SESSION) return;

  const normalized = normalizeError(err);
  const payload = {
    ...buildBasePayload(),
    ...context,
    error: normalized,
  };

  try {
    sentCount += 1;
    await addDoc(collection(db, 'client_errors'), payload);
  } catch (e) {
    console.warn('[ErrorLog] Failed to persist client error', e);
  }
};

export const initGlobalErrorHandlers = () => {
  if (typeof window === 'undefined') return;

  window.addEventListener('error', (event) => {
    const error = event.error || event.message || 'Unknown window error';
    logClientError(error, {
      type: 'error',
      source: event.filename,
      meta: {
        lineno: event.lineno,
        colno: event.colno,
      },
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    logClientError(event.reason, {
      type: 'unhandledrejection',
      source: 'promise',
    });
  });
};
