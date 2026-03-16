import { Analytics, getAnalytics, isSupported, logEvent, setUserId, setUserProperties } from 'firebase/analytics';
import { app } from '../lib/firebaseApp';
import { env } from '../config/env';

type AnalyticsParams = Record<string, string | number | null | undefined>;

type UserProperties = Record<string, string>;

let analyticsPromise: Promise<Analytics | null> | null = null;

const initAnalytics = async (): Promise<Analytics | null> => {
  if (typeof window === 'undefined') return null;
  if (import.meta.env.DEV || import.meta.env.MODE === 'test') return null;
  if (!app) return null;
  if (!env.firebase.measurementId) return null;

  const supported = await isSupported();
  if (!supported) return null;

  return getAnalytics(app);
};

const getAnalyticsInstance = () => {
  if (!analyticsPromise) {
    analyticsPromise = initAnalytics().catch((error) => {
      console.warn('[analytics] init failed', error);
      return null;
    });
  }
  return analyticsPromise;
};

export const trackEvent = async (name: string, params?: AnalyticsParams) => {
  const analytics = await getAnalyticsInstance();
  if (!analytics) return;

  try {
    logEvent(analytics, name, params);
  } catch (error) {
    console.warn('[analytics] logEvent failed', error);
  }
};

export const trackPageView = async (path: string, title?: string) => {
  if (typeof window === 'undefined') return;
  await trackEvent('page_view', {
    page_path: path,
    page_title: title || document.title,
    page_location: window.location.href,
  });
};

export const trackScreenView = async (screenName: string) => {
  await trackEvent('screen_view', {
    screen_name: screenName,
    screen_class: screenName,
  });
};

export const setAnalyticsUser = async (
  userId: string | null,
  properties?: UserProperties,
) => {
  const analytics = await getAnalyticsInstance();
  if (!analytics) return;

  try {
    if (userId) {
      setUserId(analytics, userId);
    }
    if (properties) {
      setUserProperties(analytics, properties);
    }
  } catch (error) {
    console.warn('[analytics] set user failed', error);
  }
};
