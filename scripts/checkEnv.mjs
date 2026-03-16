import { join } from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: join(process.cwd(), '.env') });

const required = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
  'VITE_FIREBASE_MEASUREMENT_ID'
];

const optional = ['VITE_PUBLIC_URL'];

const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error('[EnvCheck] Missing required env vars:');
  missing.forEach((key) => console.error(`- ${key}`));
  process.exit(1);
}

const missingOptional = optional.filter((key) => !process.env[key]);
if (missingOptional.length > 0) {
  console.warn('[EnvCheck] Missing optional env vars:');
  missingOptional.forEach((key) => console.warn(`- ${key}`));
}

console.log('[EnvCheck] OK');
