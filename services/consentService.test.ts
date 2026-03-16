import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_VERSION, STORAGE_KEYS } from '../constants';

vi.mock('./firebaseService', () => ({
  auth: null,
  db: null,
  ensureSignedIn: vi.fn().mockResolvedValue(null),
}));

import {
  canUseAI,
  getLocalConsent,
  hasAcceptedCurrentLegalVersion,
  upsertConsent,
} from './consentService';

describe('consentService', () => {
  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEYS.CONSENT);
  });

  it('persists legal acceptance metadata locally', async () => {
    const now = Date.now();
    await upsertConsent({
      aiProcessing: true,
      cloudSync: true,
      acceptedLegalVersion: LEGAL_VERSION,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      acceptedAt: now,
    });

    const stored = getLocalConsent();
    expect(stored.acceptedLegalVersion).toBe(LEGAL_VERSION);
    expect(stored.termsAcceptedAt).toBe(now);
    expect(stored.privacyAcceptedAt).toBe(now);
  });

  it('considers legal version + timestamps when checking ai access', () => {
    const now = Date.now();
    const valid = {
      aiProcessing: true,
      cloudSync: false,
      acceptedLegalVersion: LEGAL_VERSION,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    };
    expect(hasAcceptedCurrentLegalVersion(valid)).toBe(true);
    expect(canUseAI(valid)).toBe(true);
    expect(canUseAI({ ...valid, aiProcessing: false })).toBe(false);
  });
});
