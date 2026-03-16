import React, { useEffect, useMemo } from 'react';
import { AppView, UserProfile, Dish, DayPlan, SwipeDirection, AppConsent, PantryItem } from '../types';
import { INITIAL_DISHES, LEGAL_VERSION } from '../constants';
import { enrichDishDetails, generateNewDishes, generateNewDishesProgressive } from '../services/geminiService';
import { filterStarterRecipes } from '../data/starterRecipes';
import { rankDishesForProfile, type RecommendationSource } from '../services/recommendationService';
import { canSyncToCloud, canUseAI, fetchConsent, getDefaultConsent, upsertConsent } from '../services/consentService';
import { addPantryItem, deductPantryItem } from '../services/pantryService';
import { useStore } from '../store/useStore';
import IntroWalkthrough from '../components/IntroWalkthrough';
import Onboarding from '../components/Onboarding';
import SwipeDeck from '../components/SwipeDeck';
import WeeklyPlanner from '../components/WeeklyPlanner';
import GroceryList from '../components/GroceryList';
import PantryView from '../components/PantryView';
import ProfileView from '../components/ProfileView';
import DishModal from '../components/DishModal';
import Receipt from '../components/Receipt';
import CookView from '../components/CookView';
import AuthOverlay from '../components/AuthOverlay';
import CuratingScreen from '../components/CuratingScreen';
import { Layers, LayoutGrid, ClipboardList, Package, Settings, Loader2, User, LogOut, BookOpen } from 'lucide-react';
import FirebaseStatus from '../components/debug/FirebaseStatus';
import NavDock from '../components/NavDock';
import SEO from '../components/SEO';
import BlogView from '../components/BlogView';
import DailyListReadyPopup from '../components/DailyListReadyPopup';
import ProfileNudgeBanner from '../components/ProfileNudgeBanner';
import { motion, AnimatePresence } from 'framer-motion';
import { clearLocalStorage, clearSessionStorage, getLocalItem, setLocalItem } from '../utils/storage';
import { setAnalyticsUser, trackEvent, trackScreenView } from '../services/analyticsService';
import { SESSION_LOCK_TIMEOUT_MS, shouldLockSession } from '../utils/sessionSecurity';
import { persistRecommendationRun, recordPlanChanges, recordRecommendationOutcomeForDish } from '../services/recommendationTraceService';
import { applyRecommendationOutcomeToProfile } from '../services/recommendationFeedbackService';

const loadFirebaseService = (() => {
    let cached: Promise<typeof import('../services/firebaseService')> | null = null;
    return () => {
        if (!cached) {
            cached = import('../services/firebaseService');
        }
        return cached;
    };
})();

const flattenPlannedDishes = (plan: DayPlan[]) => {
    const dishes: Dish[] = [];
    plan.forEach((day) => {
        if (day.breakfast) dishes.push(day.breakfast);
        if (day.lunch) dishes.push(day.lunch);
        if (day.dinner) dishes.push(day.dinner);
    });
    return dishes;
};

const normalizePlanDishKey = (dish: Dish) =>
    (dish.localName || dish.name).trim().toLowerCase();

const buildUsageContextFromDishes = (dishes: Dish[]) => {
    const weeklyDishUsage: Record<string, number> = {};
    const weeklyPrimaryIngredientUsage: Record<string, number> = {};
    const recentCuisines: string[] = [];

    dishes.forEach((dish) => {
        const dishKey = normalizePlanDishKey(dish);
        if (dishKey) {
            weeklyDishUsage[dishKey] = (weeklyDishUsage[dishKey] || 0) + 1;
        }
        const primaryIngredient = (dish.primaryIngredient || '').trim().toLowerCase();
        if (primaryIngredient) {
            weeklyPrimaryIngredientUsage[primaryIngredient] = (weeklyPrimaryIngredientUsage[primaryIngredient] || 0) + 1;
        }
        if (dish.cuisine) {
            recentCuisines.push(dish.cuisine);
        }
    });

    return {
        weeklyDishUsage,
        weeklyPrimaryIngredientUsage,
        recentCuisines: Array.from(new Set(recentCuisines.slice(-6))),
    };
};

const getRankedStarterDishes = (
    profile: UserProfile,
    excludeDishes: Dish[],
    pantryStock: PantryItem[],
    count: number,
) => {
    if (count <= 0) {
        return [] as Dish[];
    }

    const excludedIds = new Set(excludeDishes.map((dish) => dish.id));
    const excludedNames = new Set(excludeDishes.map((dish) => normalizePlanDishKey(dish)));
    const usageContext = buildUsageContextFromDishes(excludeDishes);

    const starterPool = filterStarterRecipes({
        dietaryPreference: profile.dietaryPreference,
        allergens: profile.allergens,
        cuisines: profile.cuisines,
    }).filter((dish) => !excludedIds.has(dish.id) && !excludedNames.has(normalizePlanDishKey(dish)));

    return rankDishesForProfile(starterPool, profile, {
        strictMedical: profile.strictMedical ?? false,
        candidateSource: 'starter',
        pantryStock: pantryStock.map((item) => item.name),
        prioritizePantry: pantryStock.length > 0,
        recentIds: excludeDishes.map((dish) => dish.id),
        recentCuisines: usageContext.recentCuisines,
        weeklyDishUsage: usageContext.weeklyDishUsage,
        weeklyPrimaryIngredientUsage: usageContext.weeklyPrimaryIngredientUsage,
    }).slice(0, count);
};

const Dashboard: React.FC = () => {
    // --- Zustand Store ---
    const {
        currentUser, setCurrentUser,
        isSyncing, setIsSyncing,
        showAuth, setShowAuth,
        view, setView,
        userProfile, setUserProfile,
        availableDishes, setAvailableDishes,
        approvedDishes, setApprovedDishes,
        weeklyPlan, setWeeklyPlan,
        pantryStock, setPantryStock, togglePantryItem, updatePantryItemById, clearPantry,
        fetchingMore, setFetchingMore,
        isSeeding, setIsSeeding,
        modifyingDish, setModifyingDish,
        showReceipt, setShowReceipt,
        initialImportTab, setInitialImportTab,
        consent, setConsent,
        hydrateFromCloud, getAppState,
    } = useStore();

    const hasValidProfile = Boolean(
        userProfile &&
        userProfile.isOnboarded &&
        userProfile.name &&
        userProfile.name.trim().length >= 2
    );

    const [showDailyListReady, setShowDailyListReady] = React.useState(false);
    const [isSessionLocked, setIsSessionLocked] = React.useState(false);
    const hiddenAtRef = React.useRef<number | null>(null);

    // Generate or retrieve session ID for anonymous users
    const [sessionId] = React.useState(() => {
        const existing = getLocalItem('session_id');
        if (existing) return existing;
        const newId = `anon_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        setLocalItem('session_id', newId);
        return newId;
    });

    const userId = React.useMemo(() => currentUser?.uid || sessionId, [currentUser, sessionId]);

    useEffect(() => {
        const seen = getLocalItem('tadkaSync_dailyListReadySeen') === 'true';
        // Dynamic Trigger: 1 meal = 7, 2 meals = 14, 3 meals = 21
        const triggerThreshold = (userProfile?.mealsPerDay || 2) * 7;

        if (!seen && approvedDishes.length >= triggerThreshold && view === AppView.Planner) {
            setShowDailyListReady(true);
            setLocalItem('tadkaSync_dailyListReadySeen', 'true');
        }
    }, [approvedDishes.length, view, userProfile?.mealsPerDay]);

    useEffect(() => {
        void trackScreenView(`app_${view.toLowerCase()}`);
        void trackEvent('app_view_change', { view });
    }, [view]);

    useEffect(() => {
        void setAnalyticsUser(currentUser?.uid ?? null, {
            user_type: currentUser ? 'authenticated' : 'anonymous',
        });
    }, [currentUser?.uid]);

    useEffect(() => {
        if (showAuth) {
            void trackEvent('auth_prompt_view');
        }
    }, [showAuth]);

    useEffect(() => {
        const evaluateLock = () => {
            if (document.hidden) {
                hiddenAtRef.current = Date.now();
                return;
            }
            if (shouldLockSession(hiddenAtRef.current, Date.now(), SESSION_LOCK_TIMEOUT_MS)) {
                setIsSessionLocked(true);
                void trackEvent('session_locked', { reason: 'background_timeout' });
            }
            hiddenAtRef.current = null;
        };

        document.addEventListener('visibilitychange', evaluateLock);
        window.addEventListener('focus', evaluateLock);
        return () => {
            document.removeEventListener('visibilitychange', evaluateLock);
            window.removeEventListener('focus', evaluateLock);
        };
    }, []);

    // Initialize Auth & Local State
    useEffect(() => {
        let unsub: (() => void) | null = null;
        let cancelled = false;

        (async () => {
            try {
                const { onAuthStateChanged, fetchCloudState } = await loadFirebaseService();
                if (cancelled) return;
                unsub = onAuthStateChanged(async (firebaseUser) => {
                    if (firebaseUser && !firebaseUser.isAnonymous) {
                        setCurrentUser({
                            uid: firebaseUser.uid,
                            name: firebaseUser.displayName || 'Chef',
                            photo: firebaseUser.photoURL || ''
                        });
                        const cloudData = await fetchCloudState(firebaseUser.uid);
                        if (cloudData) {
                            hydrateFromCloud(cloudData);
                        }
                    } else {
                        setCurrentUser(null);
                    }

                    const loadedConsent = await fetchConsent();
                    setConsent(loadedConsent);
                });
            } catch (e) {
                console.warn('[auth] init failed', e);
            }
        })();

        const init = async () => {
            try {
                const loadedConsent = await fetchConsent();
                setConsent(loadedConsent);

                // Zustand persist handles profile loading, but we check intro state here
                const introSeen = getLocalItem('intro_seen');

                // If Zustand has a profile (from persist), go to Swipe
                if (hasValidProfile) {
                    setView(AppView.Planner);
                } else if (!introSeen) {
                    setView(AppView.Intro);
                } else {
                    setView(AppView.Onboarding);
                }

                // Seed initial dishes if empty
                if (availableDishes.length === 0) {
                    setAvailableDishes(INITIAL_DISHES);
                }
            } catch (e) {
                console.error("Init Error", e);
            }
        };
        init();
        return () => {
            cancelled = true;
            if (unsub) unsub();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Safety Lag Fix: Validate deck when profile changes
    useEffect(() => {
        if (!hasValidProfile || !userProfile) return;

        const isNonVegDish = (dish: Dish) => {
            const tags = dish.tags || [];
            return tags.some(t => ['Non-Veg', 'Non-Vegetarian', 'Non Veg', 'NonVeg', 'Non-veg'].includes(t));
        };

        const validateDeck = (profile: UserProfile, dishes: Dish[]) => {
            return dishes.filter(dish => {
                // Check allergens - look in dish.allergens array
                const hasUnsafeAllergen = profile.allergens.some(allergen =>
                    dish.allergens?.includes(allergen)
                );

                // Check dietary preference - look in dish.tags for diet info
                const dietMismatch =
                    (profile.dietaryPreference === 'Vegetarian' && dish.tags?.includes('Non-Veg')) ||
                    (profile.dietaryPreference === 'Vegan' && (dish.tags?.includes('Non-Veg') || dish.ingredients?.some(i => i.category === 'Dairy'))) ||
                    (profile.dietaryPreference === 'Non-Vegetarian' && !isNonVegDish(dish));

                // Enhanced: Also check for eggs in dishes (critical for Indian vegetarian / hospital settings)
                const containsEggs = (() => {
                    const eggKeywords = ['egg', 'anda', 'ande', 'omelette', 'omelet', 'scrambled'];
                    const safeKeywords = ['eggplant', 'baingan', 'brinjal'];
                    const checkText = (text: string) => {
                        const lower = text.toLowerCase();
                        if (safeKeywords.some(safe => lower.includes(safe))) return false;
                        return eggKeywords.some(e => lower.includes(e));
                    };
                    return checkText(dish.name) || dish.tags?.some(t => checkText(t)) || dish.ingredients?.some(i => checkText(i.name));
                })();

                const eggDietViolation = (profile.dietaryPreference === 'Vegetarian' || profile.dietaryPreference === 'Vegan') && containsEggs;
                const finalDietMismatch = dietMismatch || eggDietViolation;

                // Guard: Disliked Dishes (explicit user dislikes)
                const isDisliked = profile.dislikedDishes?.some(
                    dislike => dish.name.toLowerCase().includes(dislike.toLowerCase())
                );

                // Guard: Spice Preference (hospital-critical for patients with dietary restrictions)
                const spiceMismatch = (() => {
                    if (!profile.spicePreference || profile.spicePreference === 'Any') return false;
                    const spicyKeywords = ['spicy', 'extra spicy', 'hot', 'fiery', 'schezwan', 'vindaloo'];
                    const mildKeywords = ['mild', 'bland', 'light'];
                    const isSpicyDish = dish.tags?.some(t => spicyKeywords.some(k => t.toLowerCase().includes(k)));
                    const isMildDish = dish.tags?.some(t => mildKeywords.some(k => t.toLowerCase().includes(k)));
                    if (profile.spicePreference === 'Mild' && isSpicyDish) return true;
                    if (profile.spicePreference === 'Hot' && isMildDish) return true;
                    return false;
                })();

                return !hasUnsafeAllergen && !finalDietMismatch && !isDisliked && !spiceMismatch;
            });
        };

        setAvailableDishes(prev => validateDeck(userProfile, prev));
    }, [userProfile?.allergens, userProfile?.dietaryPreference]);

    // Regenerate deck when dietary preference changes
    const prevDietRef = React.useRef<UserProfile['dietaryPreference'] | null>(null);
    useEffect(() => {
        if (!hasValidProfile || !userProfile) return;
        const prevDiet = prevDietRef.current;
        if (prevDiet && prevDiet !== userProfile.dietaryPreference) {
            setAvailableDishes([]);
            handleRequestMore('diet_change');
        }
        prevDietRef.current = userProfile.dietaryPreference;
    }, [hasValidProfile, userProfile?.dietaryPreference]);

    // Sync Bridge: Push state to cloud when user is logged in
    useEffect(() => {
        if (currentUser && hasValidProfile && userProfile && canSyncToCloud(consent)) {
            const state = getAppState();
            void loadFirebaseService()
                .then(({ syncStateToCloud }) => syncStateToCloud(currentUser.uid, state))
                .catch((error) => {
                    console.warn('[cloud] sync failed', error);
                });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [approvedDishes, weeklyPlan, pantryStock, userProfile, currentUser, consent.cloudSync, consent.acceptedLegalVersion, consent.privacyAcceptedAt, consent.termsAcceptedAt]);

    const handleAuth = React.useCallback(async () => {
        setIsSyncing(true);
        try {
            void trackEvent('login_start', { method: 'google' });
            const { signInWithGoogle, fetchCloudState, reconcileGuestToUser } = await loadFirebaseService();
            const user = await signInWithGoogle();
            const cloudData = await fetchCloudState(user.uid);
            const currentLocal = getAppState();
            const reconciled = reconcileGuestToUser(currentLocal, cloudData);

            const syncedConsent = await upsertConsent({ ...consent, source: 'web' });
            setConsent(syncedConsent);
            hydrateFromCloud(reconciled);
            setCurrentUser(user);
            setShowAuth(false);
            setView(AppView.Planner);
            void trackEvent('login', { method: 'google' });
            void setAnalyticsUser(user.uid, { user_type: 'authenticated' });
        } catch (e) {
            console.error("Auth failed", e);
            void trackEvent('login_failed', { method: 'google' });
        } finally {
            setIsSyncing(false);
        }
    }, [consent, getAppState, hydrateFromCloud, setConsent, setCurrentUser, setIsSyncing, setShowAuth, setView]);

    const handleLogout = React.useCallback(async () => {
        const { logout } = await loadFirebaseService();
        await logout();
        void trackEvent('logout', { method: 'google' });
        clearLocalStorage();
        setCurrentUser(null);
        window.location.reload();
    }, [setCurrentUser]);

    const handleSwipe = React.useCallback((dishId: string, direction: SwipeDirection) => {
        const dish = availableDishes.find(d => d.id === dishId);
        if (!dish) return;

        void trackEvent('dish_swipe', {
            dish_id: dish.id,
            direction: direction.toLowerCase(),
            dish_type: dish.type,
            cuisine: dish.cuisine,
            is_staple: direction === SwipeDirection.Up ? 1 : 0,
        });

        if (userProfile) {
            import('../services/datasetService').then(({ logInteraction }) => {
                const rating = direction === SwipeDirection.Right || direction === SwipeDirection.Up
                    ? 'positive'
                    : direction === SwipeDirection.Left
                        ? 'negative'
                        : 'neutral';
                logInteraction(dish, userProfile, rating);
            });
        }

        if ((direction === SwipeDirection.Right || direction === SwipeDirection.Up) && userProfile) {
            setUserProfile(applyRecommendationOutcomeToProfile(userProfile, dish, 'liked'));
        } else if (direction === SwipeDirection.Left && userProfile) {
            setUserProfile(applyRecommendationOutcomeToProfile(userProfile, dish, 'disliked'));
        }

        if (direction === SwipeDirection.Right || direction === SwipeDirection.Up) {
            setApprovedDishes((prev) => [...prev, { ...dish, isStaple: direction === SwipeDirection.Up }]);
            void recordRecommendationOutcomeForDish(dish, 'liked', {
                swipe_direction: direction.toLowerCase(),
            });

            import('../services/userHistoryService').then(({ trackLikedDish }) => {
                if (userId) trackLikedDish(userId, dish);
            });

            if (!dish.ingredients || dish.ingredients.length === 0) {
                enrichDishDetails(dish, userProfile || undefined).then(fullDish => {
                    console.log('[Hydration] Fetched details for:', fullDish.name);
                    setApprovedDishes(prev => prev.map(d => d.id === dish.id ? { ...fullDish, isStaple: d.isStaple } : d));
                });
            }
        } else if (direction === SwipeDirection.Left) {
            void recordRecommendationOutcomeForDish(dish, 'disliked', {
                swipe_direction: direction.toLowerCase(),
            });
            import('../services/userHistoryService').then(({ trackDislikedDish }) => {
                if (userId) trackDislikedDish(userId, dish);
            });
        }

        setAvailableDishes(prev => prev.filter(d => d.id !== dishId));

        if (availableDishes.length <= 1) {
            console.log('[Dashboard] Deck empty/low. Waiting for user to request more.');
        }
    }, [availableDishes, setApprovedDishes, setAvailableDishes, userId, userProfile, setUserProfile]);

    const handleIntroComplete = React.useCallback(() => {
        setLocalItem('intro_seen', 'true');
        setView(AppView.Onboarding);
        void trackEvent('intro_complete');
    }, [setView]);

    // === NEW: Curating Screen State ===
    const [curatingDishCount, setCuratingDishCount] = React.useState(0);
    const [recentDishName, setRecentDishName] = React.useState<string | undefined>();
    const [curatingProfile, setCuratingProfile] = React.useState<UserProfile | null>(null);

    const handleOnboardingComplete = React.useCallback(async (profile: UserProfile, nextConsent: AppConsent) => {
        const storedConsent = await upsertConsent({
            ...nextConsent,
            acceptedLegalVersion: LEGAL_VERSION,
            source: 'web',
        });
        setConsent(storedConsent);
        setUserProfile(profile);
        setCuratingProfile(profile);
        void trackEvent('onboarding_complete', {
            meals_per_day: profile.mealsPerDay || 0,
            dietary_preference: profile.dietaryPreference,
            cuisines_count: profile.cuisines?.length || 0,
            allergens_count: profile.allergens?.length || 0,
            conditions_count: profile.conditions?.length || 0,
        });

        const aiEnabled = canUseAI(storedConsent);
        // Reset state for progressive loading
        setAvailableDishes([]);
        setCuratingDishCount(0);
        setView(aiEnabled ? AppView.Curating : AppView.Planner);

        // 1. Check for Pre-warmed dishes from background
        const { preWarmService } = await import('../services/preWarmService');
        const userId = currentUser?.uid || sessionId;
        preWarmService.startPreWarming(userId, profile);
        // 2. Seed a local-first buffer immediately, then let cloud enrichment fill the rest.
        const TARGET_DISHES = 10;
        const STARTER_BUFFER_COUNT = aiEnabled ? 4 : TARGET_DISHES;
        const initialDishes = getRankedStarterDishes(profile, approvedDishes, pantryStock, STARTER_BUFFER_COUNT);

        // 3. Display initial batch INSTANTLY (No artificial delays)
        setAvailableDishes(prev => {
            // Basic dedup against existing (unlikely on fresh start but good practice)
            const unique = initialDishes.filter(d => !prev.some(pd => pd.id === d.id));
            return [...prev, ...unique];
        });
        setCuratingDishCount(initialDishes.length);
        if (initialDishes.length > 0) setRecentDishName(initialDishes[initialDishes.length - 1].name);
        traceRecommendationCandidates('onboarding_starter_seed', initialDishes, 'starter', aiEnabled ? 'starter_buffer_before_ai' : 'starter_only_mode');

        if (!aiEnabled) {
            setRecentDishName(initialDishes[initialDishes.length - 1]?.name);
            return;
        }

        // 4. Start AI generation (High Priority) to fill the rest of the batch
        const neededFromAI = TARGET_DISHES - initialDishes.length;
        if (neededFromAI > 0) {
            const avoidNames = [...initialDishes.map(d => d.name), ...approvedDishes.map(d => d.name)];
            // Pass 'true' for isBackground to NOT block UI, but here we want to see it coming in
            // actually we want "Curating" screen to show progress
            generateNewDishesProgressive(
                neededFromAI,
                profile,
                (newDish) => {
                    // FIX: Final Safety Check before displaying
                    const isSafe = (() => {
                        if (profile.dietaryPreference === 'Vegetarian' && newDish.tags?.includes('Non-Veg')) return false;
                        if (profile.dietaryPreference === 'Non-Vegetarian' && !newDish.tags?.includes('Non-Veg') && !newDish.tags?.includes('Non-Vegetarian')) return false;
                        return true;
                    })();

                    if (!isSafe) {
                        console.warn(`[Curating] Skipped unsafe dish: ${newDish.name}`);
                        return;
                    }

                    setAvailableDishes(prev => {
                        if (prev.some(d => d.id === newDish.id || d.name.toLowerCase() === newDish.name.toLowerCase())) return prev;
                        return [...prev, newDish];
                    });
                    setCuratingDishCount(prev => prev + 1);
                    setRecentDishName(newDish.name);
                },
                'Explorer',
                avoidNames
            ).catch(e => console.error("[Curating] Generation error:", e));
        }
    }, [currentUser, sessionId, approvedDishes, pantryStock, setAvailableDishes, setConsent, setCuratingDishCount, setRecentDishName, setUserProfile, setCuratingProfile, setView]);

    const handleCuratingComplete = React.useCallback(() => {
        setView(AppView.Planner);
        setCuratingProfile(null);
        void trackEvent('curation_complete');
    }, [setView, setCuratingProfile]);

    const handlePlanUpdate = React.useCallback((nextPlan: DayPlan[]) => {
        const previousPlan = weeklyPlan;
        setWeeklyPlan(nextPlan);
        void recordPlanChanges(previousPlan, nextPlan);

        if (!userProfile) {
            return;
        }

        const previousDishes = flattenPlannedDishes(previousPlan);
        const nextDishes = flattenPlannedDishes(nextPlan);
        const previousKeys = new Set(previousDishes.map(normalizePlanDishKey));
        const nextKeys = new Set(nextDishes.map(normalizePlanDishKey));
        let updatedProfile = userProfile;

        nextDishes
            .filter((dish) => !previousKeys.has(normalizePlanDishKey(dish)))
            .forEach((dish) => {
                updatedProfile = applyRecommendationOutcomeToProfile(updatedProfile, dish, 'planned');
            });

        previousDishes
            .filter((dish) => !nextKeys.has(normalizePlanDishKey(dish)))
            .forEach((dish) => {
                updatedProfile = applyRecommendationOutcomeToProfile(updatedProfile, dish, 'removed_from_plan');
            });

        if (updatedProfile !== userProfile) {
            setUserProfile(updatedProfile);
        }
    }, [weeklyPlan, setWeeklyPlan, userProfile, setUserProfile]);

    const traceRecommendationCandidates = React.useCallback((
        context: string,
        dishes: Dish[],
        source: RecommendationSource,
        note?: string,
    ) => {
        if (!userProfile || dishes.length === 0) {
            return;
        }
        void persistRecommendationRun({
            userId,
            profile: userProfile,
            context,
            requestedCount: dishes.length,
            note,
            candidates: dishes.map((dish, index) => ({
                dish,
                source,
                rank: index + 1,
                score: dish.matchScore,
            })),
        });
    }, [userId, userProfile]);

    const handleRequestMore = React.useCallback(async (source: 'manual' | 'diet_change' | 'auto' = 'manual') => {
        if (!hasValidProfile || !userProfile) return;

        const aiEnabled = canUseAI(consent);
        const localBufferCount = aiEnabled
            ? (availableDishes.length < 4 ? 4 - availableDishes.length : 0)
            : 6;
        const localBuffer = getRankedStarterDishes(
            userProfile,
            [...availableDishes, ...approvedDishes],
            pantryStock,
            localBufferCount,
        );

        if (localBuffer.length > 0) {
            setAvailableDishes((prev) => {
                const seen = new Set(prev.map((dish) => normalizePlanDishKey(dish)));
                const unique = localBuffer.filter((dish) => !seen.has(normalizePlanDishKey(dish)));
                return unique.length > 0 ? [...prev, ...unique] : prev;
            });
            traceRecommendationCandidates(
                'manual_request_' + source + '_starter_buffer',
                localBuffer,
                'starter',
                aiEnabled ? 'local_first_buffer_before_ai' : 'ai_disabled_or_not_consented',
            );
        }

        if (!aiEnabled) {
            return;
        }

        setFetchingMore(true);
        void trackEvent('dish_generate_request', { source });

        const avoidNames = [
            ...availableDishes.map(d => d.name),
            ...approvedDishes.map(d => d.name),
            ...localBuffer.map(d => d.name),
            ...(userProfile.dislikedDishes || [])
        ];

        const startLength = availableDishes.length + localBuffer.length;

        try {
            await generateNewDishesProgressive(10, userProfile, (newDish) => {
                setAvailableDishes((prev) => {
                    if (prev.some(d => d.id === newDish.id || d.name.toLowerCase() === newDish.name.toLowerCase())) return prev;
                    if (approvedDishes.some(d => d.name.toLowerCase() === newDish.name.toLowerCase())) return prev;
                    return [...prev, newDish];
                });
            }, 'Explorer', avoidNames);

            // RETRY STRATEGY: Check if we actually added anything
            // We use a timeout to allow state updates to settle (simulated check via getAppState logic if needed, 
            // but relying on local var isn't enough due to closures. We will trust the async flow).
            // Actually, best way is to check the store directly or wait a tick.

            setTimeout(() => {
                const current = useStore.getState().availableDishes;
                if (current.length === startLength) {
                    console.log("[Dashboard] Generation yielded 0 new dishes. Retrying with loose constraints...");
                    // Retry ONCE with fewer items and random seed context
                    generateNewDishesProgressive(5, userProfile, (retryDish) => {
                        setAvailableDishes(prev => {
                            if (prev.some(d => d.name.toLowerCase() === retryDish.name.toLowerCase())) return prev;
                            return [...prev, retryDish];
                        });
                    }, 'Surprise', avoidNames).finally(() => setFetchingMore(false));
                } else {
                    setFetchingMore(false);
                }
            }, 1000); // 1s buffer for state propogation

        } catch (e) {
            console.error("Manual fetch failed", e);
            setFetchingMore(false);
        }
    }, [availableDishes, approvedDishes, consent, pantryStock, userProfile, setFetchingMore, setAvailableDishes]);

    const handleConsentUpdate = React.useCallback(async (updates: Partial<AppConsent>) => {
        const next = await upsertConsent(updates);
        setConsent(next);
        void trackEvent('consent_update', {
            ai_processing: next.aiProcessing ? 1 : 0,
            cloud_sync: next.cloudSync ? 1 : 0,
            legal_version: next.acceptedLegalVersion || 'none',
        });
    }, [setConsent]);

    const handleDeleteMyData = React.useCallback(async () => {
        if (!window.confirm('Delete cloud profile + consent data, attempt account deletion, clear local data, and sign out?')) {
            return;
        }

        try {
            void trackEvent('delete_my_data_start');
            const { ensureSignedIn, deleteCloudUserData, deleteCurrentUserAccount } = await loadFirebaseService();
            const firebaseUser = await ensureSignedIn();
            if (firebaseUser?.uid) {
                await deleteCloudUserData(firebaseUser.uid);
            }
            const accountDeleted = await deleteCurrentUserAccount();
            if (!accountDeleted) {
                window.alert('Data deleted. Account deletion needs recent sign-in. Sign in again and retry to fully remove the account.');
            }
        } catch (error) {
            console.error('Delete My Data failed', error);
        } finally {
            const { logout } = await loadFirebaseService();
            await logout().catch((error) => console.warn('Logout after delete failed', error));
            clearLocalStorage();
            clearSessionStorage();
            void trackEvent('delete_my_data_complete');
            window.location.href = '/';
        }
    }, []);

    const isCookView = useMemo(() => new URLSearchParams(window.location.search).get('view') === 'cook', []);
    if (isCookView) return <CookView />;

    if (view === AppView.Intro) return <IntroWalkthrough onComplete={handleIntroComplete} />;

    if (isSeeding) return <div className="h-screen flex flex-col items-center justify-center bg-[#F8F5F2] font-mono text-xs text-[#1A4D2E]"><Loader2 className="animate-spin mb-4" />Creating your menu...</div>;
    if (!hasValidProfile || view === AppView.Onboarding) return <Onboarding onComplete={handleOnboardingComplete} />;

    // NEW: Curating Screen after onboarding
    if (view === AppView.Curating) {
        return (
            <CuratingScreen
                dishesLoaded={curatingDishCount}
                targetDishes={10}
                recentDishName={recentDishName}
                userCuisines={curatingProfile?.cuisines || userProfile?.cuisines}
                onComplete={handleCuratingComplete}
            />
        );
    }

    const handleFactoryReset = async () => {
        if (!window.confirm("Are you sure? This will wipe all data and cannot be undone.")) return;

        try {
            // 1. Sign out of Firebase (clears IndexedDB auth)
            const { logout } = await loadFirebaseService();
            await logout();

            // 2. Clear Local Persistence
            clearLocalStorage();
            clearSessionStorage();

            // 3. Clear IndexedDB (Firebase often uses this)
            if (window.indexedDB && window.indexedDB.databases) {
                const dbs = await window.indexedDB.databases();
                dbs.forEach(db => {
                    if (db.name) window.indexedDB.deleteDatabase(db.name);
                });
            }

            // 4. Hard Redirect to Root
            window.location.href = '/';
        } catch (e) {
            console.error("Factory Reset failed:", e);
            // Fallback
            clearLocalStorage();
            window.location.reload();
        }
    };

    return (
        <div className="relative h-screen flex flex-col bg-background text-ink overflow-hidden selection:bg-brand-100 selection:text-brand-900 font-sans">
            <SEO title="My Kitchen" />

            {/* Header: Clean & Minimal - Glass Effect */}
            <div className="absolute top-0 w-full px-6 py-4 flex justify-between items-center z-50 pointer-events-none">
                <div className="pointer-events-auto flex items-center gap-3">
                    <span className="font-display text-2xl font-black tracking-tight text-ink bg-clip-text text-transparent bg-gradient-to-r from-ink to-ink-light">TadkaSync.</span>
                </div>

                <div className="pointer-events-auto">
                    <button
                        onClick={() => currentUser ? handleLogout() : setShowAuth(true)}
                        onTouchEnd={(e) => {
                            e.preventDefault();
                            currentUser ? handleLogout() : setShowAuth(true);
                        }}
                        className="bg-white/50 backdrop-blur-md border border-white/20 px-4 py-2 rounded-full shadow-premium hover:shadow-premium-hover hover:bg-white transition-all flex items-center gap-2 group"
                    >
                        {currentUser ? (
                            <>
                                <img src={currentUser.photo} className="w-6 h-6 rounded-full border border-white shadow-sm" alt="Profile" />
                                <LogOut size={14} className="opacity-50 group-hover:opacity-100 transition-opacity" />
                            </>
                        ) : (
                            <span className="font-display text-xs font-bold uppercase tracking-wider text-ink-light group-hover:text-brand-600">Sign In</span>
                        )}
                    </button>
                </div>
            </div>

            <div className="flex-1 relative overflow-hidden pt-20 pb-28">
                {userProfile && (
                    <ProfileNudgeBanner
                        view={view}
                        userProfile={userProfile}
                        pantryCount={pantryStock.length}
                        approvedCount={approvedDishes.length}
                        onOpenProfile={() => setView(AppView.Profile)}
                        onOpenPantry={() => setView(AppView.Pantry)}
                        onEnableStrictMedical={() => {
                            setUserProfile({ ...userProfile, strictMedical: true });
                            void trackEvent('profile_nudge_complete', { nudge: 'strict_medical' });
                        }}
                    />
                )}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={view}
                        initial={{ opacity: 0, y: 10, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 1.02 }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }} // Apple-style easing
                        className="h-full w-full max-w-md mx-auto relative"
                    >
                        {view === AppView.Swipe && (
                            <SwipeDeck
                                dishes={availableDishes.filter(d => !approvedDishes.some(ad => ad.id === d.id))}
                                approvedDishes={approvedDishes}
                                approvedCount={approvedDishes.length}
                                onSwipe={handleSwipe}
                                onModify={setModifyingDish}
                                onImport={(d) => { setAvailableDishes(prev => [d, ...prev]); setApprovedDishes(prev => [...prev, d]); }}
                                onDelete={(id) => setApprovedDishes(prev => prev.filter(d => d.id !== id))}
                                pantryStock={pantryStock}
                                userProfile={userProfile}
                                fetchingMore={fetchingMore}
                                initialImportTab={initialImportTab}
                                onRequestMore={handleRequestMore}
                            />
                        )}
                        {view === AppView.Planner && <WeeklyPlanner approvedDishes={approvedDishes} userProfile={userProfile} onPlanUpdate={handlePlanUpdate} onRequestMoreDishes={() => { }} onPublish={() => setShowReceipt(true)} pantryStock={pantryStock} onDishClick={(dish) => setModifyingDish(dish)} />}
                        {view === AppView.Shopping && <GroceryList plan={weeklyPlan} pantryStock={pantryStock} onToggleItem={(item) => {
                            togglePantryItem(item);
                        }} onPrintTicket={() => setShowReceipt(true)} />}
                        {view === AppView.Pantry && <PantryView pantryStock={pantryStock} onToggleItem={togglePantryItem} onUpdateItem={updatePantryItemById} onBatchAdd={(items) => setPantryStock(prev => items.reduce((acc, item) => addPantryItem(acc, { name: item }), prev))} onClear={clearPantry} onCookFromPantry={() => { setInitialImportTab('pantry'); setView(AppView.Swipe); }} />}
                        {view === AppView.Journal && <BlogView />}
                        {view === AppView.Profile && (
                            <ProfileView
                                userProfile={userProfile}
                                consent={consent}
                                onUpdateProfile={setUserProfile}
                                onUpdateConsent={handleConsentUpdate}
                                onFactoryReset={handleFactoryReset}
                                onDeleteMyData={handleDeleteMyData}
                            />
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>

            {/* Bottom Dock: Premium Floating Glass */}
            {/* BOUNTY FIX: Extracted to component */}
            <NavDock view={view} setView={setView} />

            <DailyListReadyPopup
                open={showDailyListReady}
                onClose={() => setShowDailyListReady(false)}
                onOpenPlanner={() => {
                    setShowDailyListReady(false);
                    setView(AppView.Planner);
                }}
            />

            {showAuth && <AuthOverlay onLogin={handleAuth} onClose={() => setShowAuth(false)} loading={isSyncing} />}

            {
                modifyingDish && (
                    <DishModal
                        dish={modifyingDish}
                        userProfile={userProfile || undefined}
                        onClose={() => setModifyingDish(null)}
                        onSave={(id, notes, servings) => {
                            setApprovedDishes(prev => prev.map(d => d.id === id ? { ...d, userNotes: notes, servings } : d));
                            setModifyingDish(null);
                        }}
                        onUpdate={(updatedDish) => {
                            setApprovedDishes(prev => prev.map(d => d.id === updatedDish.id ? updatedDish : d));
                            setAvailableDishes(prev => prev.map(d => d.id === updatedDish.id ? updatedDish : d));
                            setModifyingDish(updatedDish);
                        }}
                        onCook={(dish, usedIngredients) => {
                            void recordRecommendationOutcomeForDish(dish, 'cooked', {
                                usedIngredientsCount: usedIngredients.length,
                            });

                            // Find pantry items that match used ingredients and remove them
                            setPantryStock(prev => {
                                let currentStock = [...prev];
                                usedIngredients.forEach(ingredientName => {
                                    const match = currentStock.find(i => i.name.toLowerCase() === ingredientName.toLowerCase());
                                    if (match) {
                                        currentStock = deductPantryItem(currentStock, match.id);
                                    }
                                });
                                return currentStock;
                            });

                            // BOUNTY FIX: Infinite Credit Exploit
                            const now = Date.now();
                            const timeSinceLastCook = now - (dish.lastCooked || 0);
                            const COOLDOWN = 12 * 60 * 60 * 1000; // 12 Hours

                            if (timeSinceLastCook > COOLDOWN) {
                                // Award credits only if outside cooldown
                                if (userProfile) {
                                    const cookedProfile = applyRecommendationOutcomeToProfile(userProfile, dish, 'cooked');
                                    setUserProfile({ ...cookedProfile, credits: (userProfile.credits || 0) + 3 });
                                }
                                // Update lastCooked on the dish
                                setApprovedDishes(prev => prev.map(d => d.id === dish.id ? { ...d, lastCooked: now } : d));
                            } else {
                                if (userProfile) {
                                    setUserProfile(applyRecommendationOutcomeToProfile(userProfile, dish, 'cooked'));
                                }
                                console.log(`[Economy] Credit farming blocked. Cooldown active for: ${dish.name}`);
                            }

                            setModifyingDish(null);
                        }}
                    />
                )
            }

            {
                showReceipt && (
                    <Receipt
                        plan={weeklyPlan}
                        missingIngredients={[]}
                        onClose={() => setShowReceipt(false)}
                        onSend={() => {
                            alert("Order Transmitted (Simulated)");
                            setShowReceipt(false);
                        }}
                    />
                )
            }
            {isSessionLocked && (
                <div className="absolute inset-0 z-[120] bg-[#1A4D2E] text-[#F8F5F2] flex items-center justify-center p-6">
                    <div className="max-w-md w-full bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-6 text-center">
                        <h2 className="font-serif text-3xl mb-3">Session Locked</h2>
                        <p className="text-sm opacity-80 mb-6">
                            TadkaSync locked after 5 minutes in background.
                        </p>
                        <button
                            onClick={() => {
                                setIsSessionLocked(false);
                                void trackEvent('session_unlock');
                            }}
                            className="w-full bg-[#F9C74F] text-[#1A4D2E] py-3 rounded-full font-mono text-xs uppercase tracking-widest font-bold"
                        >
                            Unlock Session
                        </button>
                    </div>
                </div>
            )}
            {/* Debug Tool */}
            {/* <FirebaseStatus /> -- Hidden for production feel */}
        </div >
    );
};

export default Dashboard;














