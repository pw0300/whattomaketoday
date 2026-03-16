export const SESSION_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

export const shouldLockSession = (
  hiddenAt: number | null,
  now = Date.now(),
  timeoutMs = SESSION_LOCK_TIMEOUT_MS,
): boolean => {
  if (hiddenAt == null) return false;
  return now - hiddenAt >= timeoutMs;
};
