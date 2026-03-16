import { LEGAL_VERSION, STORAGE_KEYS } from '../constants';
import { AppConsent } from '../types';
import { getLocalJSON, setLocalJSON } from '../utils/storage';

const defaultConsent: AppConsent = {
  aiProcessing: false,
  cloudSync: false,
  source: 'web',
};

const hasTimestamp = (value: unknown): boolean => {
  if (typeof value === 'number') return true;
  if (!value || typeof value !== 'object') return false;
  return typeof (value as { toMillis?: unknown }).toMillis === 'function';
};

export const hasAcceptedCurrentLegalVersion = (consent: Partial<AppConsent> | null | undefined): boolean => {
  if (!consent) return false;
  return (
    consent.acceptedLegalVersion === LEGAL_VERSION &&
    hasTimestamp(consent.termsAcceptedAt) &&
    hasTimestamp(consent.privacyAcceptedAt)
  );
};

export const canUseAI = (consent: Partial<AppConsent> | null | undefined): boolean =>
  Boolean(consent?.aiProcessing) && hasAcceptedCurrentLegalVersion(consent);

export const canSyncToCloud = (consent: Partial<AppConsent> | null | undefined): boolean =>
  Boolean(consent?.cloudSync) && hasAcceptedCurrentLegalVersion(consent);

export const getLocalConsent = (): AppConsent =>
  ({ ...defaultConsent, ...getLocalJSON<AppConsent>(STORAGE_KEYS.CONSENT, defaultConsent) });

const saveLocalConsent = (consent: AppConsent) => {
  setLocalJSON(STORAGE_KEYS.CONSENT, consent);
};

export const upsertConsent = async (update: Partial<AppConsent>): Promise<AppConsent> => {
  const merged: AppConsent = {
    ...getLocalConsent(),
    ...update,
    source: 'web',
  };
  saveLocalConsent(merged);
  try {
    const [{ auth, db }, { doc, setDoc, serverTimestamp }] = await Promise.all([
      import('./firebaseService'),
      import('firebase/firestore'),
    ]);
    const user = auth?.currentUser;
    if (!user || !db) return merged;

    await setDoc(
      doc(db, 'user_consents', user.uid),
      {
        ...merged,
        disclosureVersion: LEGAL_VERSION,
        source: 'web',
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    console.warn('[consent] cloud sync failed', error);
  }

  return merged;
};

export const fetchConsent = async (): Promise<AppConsent> => {
  const local = getLocalConsent();
  try {
    const [{ auth, db }, { doc, getDoc }] = await Promise.all([
      import('./firebaseService'),
      import('firebase/firestore'),
    ]);
    const user = auth?.currentUser;
    if (!user || !db) return local;

    const consentDoc = await getDoc(doc(db, 'user_consents', user.uid));
    if (!consentDoc.exists()) return local;

    const cloud = consentDoc.data() as Partial<AppConsent>;
    const merged: AppConsent = {
      ...local,
      ...cloud,
      source: 'web',
    };
    saveLocalConsent(merged);
    return merged;
  } catch (error) {
    console.warn('[consent] fetch failed', error);
    return local;
  }
};

export const getDefaultConsent = (): AppConsent => ({ ...defaultConsent });
