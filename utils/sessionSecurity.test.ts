import { describe, expect, it } from 'vitest';
import { SESSION_LOCK_TIMEOUT_MS, shouldLockSession } from './sessionSecurity';

describe('sessionSecurity', () => {
  it('locks session when hidden beyond timeout', () => {
    const now = 10000;
    const hiddenAt = now - SESSION_LOCK_TIMEOUT_MS - 1;
    expect(shouldLockSession(hiddenAt, now, SESSION_LOCK_TIMEOUT_MS)).toBe(true);
  });

  it('does not lock session when hidden less than timeout', () => {
    const now = 10000;
    const hiddenAt = now - SESSION_LOCK_TIMEOUT_MS + 1;
    expect(shouldLockSession(hiddenAt, now, SESSION_LOCK_TIMEOUT_MS)).toBe(false);
  });
});
