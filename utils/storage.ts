type StorageFactory = () => Storage | null;

const resolveStorage = (factory: StorageFactory): Storage | null => {
  try {
    if (typeof window === 'undefined') return null;
    return factory();
  } catch (e) {
    console.warn('[Storage] Access blocked', e);
    return null;
  }
};

const createSafeStorage = (factory: StorageFactory): Storage => {
  return {
    get length() {
      return resolveStorage(factory)?.length ?? 0;
    },
    clear() {
      try {
        resolveStorage(factory)?.clear();
      } catch (e) {
        console.warn('[Storage] clear failed', e);
      }
    },
    getItem(key: string) {
      try {
        return resolveStorage(factory)?.getItem(key) ?? null;
      } catch (e) {
        console.warn(`[Storage] getItem failed for "${key}"`, e);
        return null;
      }
    },
    key(index: number) {
      try {
        return resolveStorage(factory)?.key(index) ?? null;
      } catch (e) {
        console.warn(`[Storage] key lookup failed for ${index}`, e);
        return null;
      }
    },
    removeItem(key: string) {
      try {
        resolveStorage(factory)?.removeItem(key);
      } catch (e) {
        console.warn(`[Storage] removeItem failed for "${key}"`, e);
      }
    },
    setItem(key: string, value: string) {
      try {
        resolveStorage(factory)?.setItem(key, value);
      } catch (e) {
        console.warn(`[Storage] setItem failed for "${key}"`, e);
      }
    }
  } as Storage;
};

export const safeLocalStorage = createSafeStorage(() => window.localStorage);
export const safeSessionStorage = createSafeStorage(() => window.sessionStorage);

export const getLocalItem = (key: string) => safeLocalStorage.getItem(key);
export const setLocalItem = (key: string, value: string) => safeLocalStorage.setItem(key, value);
export const removeLocalItem = (key: string) => safeLocalStorage.removeItem(key);
export const clearLocalStorage = () => safeLocalStorage.clear();

export const getSessionItem = (key: string) => safeSessionStorage.getItem(key);
export const setSessionItem = (key: string, value: string) => safeSessionStorage.setItem(key, value);
export const removeSessionItem = (key: string) => safeSessionStorage.removeItem(key);
export const clearSessionStorage = () => safeSessionStorage.clear();

export const getLocalJSON = <T>(key: string, fallback: T): T => {
  const raw = getLocalItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch (e) {
    console.warn(`[Storage] Failed to parse JSON for "${key}"`, e);
    return fallback;
  }
};

export const setLocalJSON = <T>(key: string, value: T) => {
  try {
    setLocalItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[Storage] Failed to stringify JSON for "${key}"`, e);
  }
};

export const getSessionJSON = <T>(key: string, fallback: T): T => {
  const raw = getSessionItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch (e) {
    console.warn(`[Storage] Failed to parse session JSON for "${key}"`, e);
    return fallback;
  }
};

export const setSessionJSON = <T>(key: string, value: T) => {
  try {
    setSessionItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`[Storage] Failed to stringify session JSON for "${key}"`, e);
  }
};
