import React, { useState, useEffect } from 'react';
import { Dish, DayPlan, VibeMode, UserProfile, PantryItem, Macros, SpicePreference, MustHaveIngredient, HealthCondition } from '../types';
import { DAYS_OF_WEEK } from '../constants';
import { generateCookAudio, generateCookInstructions } from '../services/geminiService';
import { RefreshCw, Zap, Coffee, Sun, RotateCw, Send, ArrowDownCircle, Eraser, Lock, Unlock, Sparkles, Link as LinkIcon, CheckSquare, Square, MessageCircle, Mic, Play, Loader2 } from 'lucide-react';
import DelegateModal from './DelegateModal';
import SavedRecipeInbox from './SavedRecipeInbox';
import { getMealSuggestion } from '../utils/mealPairings';
import { getBestPairing } from '../services/sideDishService';
import { rankDishesForProfile } from '../services/recommendationService';
import { getLocalItem, setLocalItem } from '../utils/storage';
import { trackEvent } from '../services/analyticsService';

interface Props {
  approvedDishes: Dish[];
  userProfile: UserProfile;
  onPlanUpdate: (plan: DayPlan[]) => void;
  onRequestMoreDishes: (context: VibeMode) => void;
  onPublish: () => void;
  pantryStock?: PantryItem[];
  onDishClick: (dish: Dish) => void; // BOUNTY FIX: Enable Navigation
}

type MustHaveTarget = {
  key: string;
  label: string;
  frequency: number;
};

type MealLogEntry = {
  dishId: string;
  macros: Macros;
  loggedAt: number;
};

type MealLog = Record<string, { breakfast?: MealLogEntry; lunch?: MealLogEntry; dinner?: MealLogEntry }>;

type DishPickOptions = {
  typeFilter?: 'Breakfast' | 'Lunch' | 'Dinner';
  excludeIds?: string[];
  recentIds?: string[];
  prioritizePantry?: boolean;
  remainingCalories?: number;
  remainingProtein?: number;
  proteinOverage?: boolean;
  spicePreference?: SpicePreference;
  mustHaveTargets?: MustHaveTarget[];
  ingredientCounts?: Record<string, number>;
  remainingSlots?: number;
  strictMedical?: boolean;
  plannedDishes?: Dish[];
  sessionContext?: string;
};

type DelegateModalConfig = {
  plan: DayPlan[];
  title: string;
  contextLabel: string;
  notePlaceholder: string;
  primaryActionLabel: string;
};

const WeeklyPlanner: React.FC<Props> = ({ approvedDishes, userProfile, onPlanUpdate, onRequestMoreDishes, onPublish, pantryStock = [], onDishClick }) => {
  const [mode, setMode] = useState<VibeMode>('Comfort');
  const [weekPlan, setWeekPlan] = useState<DayPlan[]>([]);
  const [regenerating, setRegenerating] = useState(false);
  const [swappingSlot, setSwappingSlot] = useState<{ dayIndex: number, type: 'breakfast' | 'lunch' | 'dinner' } | null>(null);
  const [showLinkCopied, setShowLinkCopied] = useState(false);
  const [delegateModalConfig, setDelegateModalConfig] = useState<DelegateModalConfig | null>(null);
  const [mealLog, setMealLog] = useState<MealLog>({});
  const mealsPerDay = Math.max(1, Math.min(3, userProfile.mealsPerDay || 2));
  const showBreakfast = mealsPerDay === 3;
  const showLunch = mealsPerDay >= 2;

  // BOUNTY FIX: Store timer handles for cleanup
  const generateTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const magicFillTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const swapTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup timers on unmount
  React.useEffect(() => {
    return () => {
      if (generateTimeoutRef.current) clearTimeout(generateTimeoutRef.current);
      if (magicFillTimeoutRef.current) clearTimeout(magicFillTimeoutRef.current);
      if (swapTimeoutRef.current) clearTimeout(swapTimeoutRef.current);
    };
  }, []);

  // Cook Bridge State
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isGeneratingText, setIsGeneratingText] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  // Load from LocalStorage on mount
  useEffect(() => {
    const savedPlan = getLocalItem('tadkaSync_weeklyPlan');
    if (savedPlan) {
      try {
        const parsed = JSON.parse(savedPlan);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setWeekPlan(parsed);
          onPlanUpdate(parsed);
          return;
        }
      } catch (e) {
        console.error("Failed to parse saved plan", e);
      }
    }
    // Initialize empty if no save
    const blankPlan = DAYS_OF_WEEK.map(day => ({ day, breakfast: null, lunch: null, dinner: null, isLocked: false }));
    setWeekPlan(blankPlan);
  }, []);

  useEffect(() => {
    if (weekPlan.length > 0) {
      setLocalItem('tadkaSync_weeklyPlan', JSON.stringify(weekPlan));
    }
  }, [weekPlan]);

  useEffect(() => {
    if (weekPlan.length === 0) return;
    let changed = false;
    const nextPlan = weekPlan.map(day => {
      let updated = day;
      if (mealsPerDay < 3 && day.breakfast) {
        updated = { ...updated, breakfast: null };
        changed = true;
      }
      if (mealsPerDay < 2 && day.lunch) {
        updated = { ...updated, lunch: null };
        changed = true;
      }
      return updated;
    });
    if (changed) {
      setWeekPlan(nextPlan);
      onPlanUpdate(nextPlan);
    }
  }, [mealsPerDay, weekPlan, onPlanUpdate]);

  useEffect(() => {
    const savedLog = getLocalItem('tadkaSync_mealLog');
    if (savedLog) {
      try {
        const parsed = JSON.parse(savedLog);
        if (parsed && typeof parsed === 'object') {
          setMealLog(parsed);
        }
      } catch (e) {
        console.warn("Failed to parse meal log", e);
      }
    }
  }, []);

  useEffect(() => {
    setLocalItem('tadkaSync_mealLog', JSON.stringify(mealLog));
  }, [mealLog]);

  const formatDateKey = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getWeekStart = () => {
    const now = new Date();
    const day = now.getDay(); // 0=Sun
    const diff = day === 0 ? -6 : 1 - day; // Monday as start
    const monday = new Date(now);
    monday.setDate(now.getDate() + diff);
    monday.setHours(0, 0, 0, 0);
    return monday;
  };

  const getDateKeyForIndex = (index: number) => {
    const start = getWeekStart();
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return formatDateKey(date);
  };

  const normalizeText = (value: string) => value.toLowerCase().trim();

  const splitByRatios = (total: number, ratios: number[]) => {
    const safeTotal = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
    if (safeTotal === 0 || ratios.length === 0) {
      return ratios.map(() => 0);
    }
    const normalized = ratios.map(r => Math.max(0, r));
    const ratioSum = normalized.reduce((acc, val) => acc + val, 0);
    if (ratioSum === 0) {
      return ratios.map(() => 0);
    }
    const raw = normalized.map(r => (r / ratioSum) * safeTotal);
    const base = raw.map(value => Math.floor(value));
    let remainder = safeTotal - base.reduce((acc, val) => acc + val, 0);
    const order = raw
      .map((value, index) => ({ index, frac: value - Math.floor(value) }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < remainder; i += 1) {
      base[order[i % order.length].index] += 1;
    }
    return base;
  };

  const getMealBudgets = (remainingCalories: number, remainingProtein: number) => {
    if (mealsPerDay <= 1) {
      return {
        breakfast: { calories: 0, protein: 0 },
        lunch: { calories: 0, protein: 0 },
        dinner: {
          calories: Number.isFinite(remainingCalories) ? Math.max(0, Math.round(remainingCalories)) : 0,
          protein: Number.isFinite(remainingProtein) ? Math.max(0, Math.round(remainingProtein)) : 0
        }
      };
    }

    if (mealsPerDay === 2) {
      const [lunchCalories, dinnerCalories] = splitByRatios(remainingCalories, [0.4, 0.6]);
      const [lunchProtein, dinnerProtein] = splitByRatios(remainingProtein, [0.4, 0.6]);
      return {
        breakfast: { calories: 0, protein: 0 },
        lunch: { calories: lunchCalories, protein: lunchProtein },
        dinner: { calories: dinnerCalories, protein: dinnerProtein }
      };
    }

    const [breakfastCalories, lunchCalories, dinnerCalories] = splitByRatios(remainingCalories, [0.25, 0.45, 0.3]);
    const [breakfastProtein, lunchProtein, dinnerProtein] = splitByRatios(remainingProtein, [0.25, 0.45, 0.3]);
    return {
      breakfast: { calories: breakfastCalories, protein: breakfastProtein },
      lunch: { calories: lunchCalories, protein: lunchProtein },
      dinner: { calories: dinnerCalories, protein: dinnerProtein }
    };
  };

  const buildMustHaveTargets = (items?: MustHaveIngredient[]): MustHaveTarget[] => {
    const targets = (items || [])
      .map(item => ({
        key: normalizeText(item.name),
        label: item.name.trim(),
        frequency: Math.max(1, Math.min(7, Math.round(item.frequencyPerWeek || 1)))
      }))
      .filter(item => item.label.length > 0);

    const merged = new Map<string, MustHaveTarget>();
    targets.forEach(target => {
      const existing = merged.get(target.key);
      if (!existing || existing.frequency < target.frequency) {
        merged.set(target.key, target);
      }
    });

    return Array.from(merged.values());
  };

  const getDishIngredientMatches = (dish: Dish, targets: MustHaveTarget[]) => {
    if (!dish) return [];
    const haystack = [
      dish.name,
      dish.localName,
      dish.description,
      dish.primaryIngredient,
      ...(dish.tags || []),
      ...(dish.ingredients || []).map(i => i.name)
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return targets.filter(target => haystack.includes(target.key)).map(target => target.key);
  };

  const incrementIngredientCounts = (dish: Dish | null, targets: MustHaveTarget[], counts: Record<string, number>) => {
    if (!dish || targets.length === 0) return;
    const matches = getDishIngredientMatches(dish, targets);
    matches.forEach(key => {
      counts[key] = (counts[key] || 0) + 1;
    });
  };

  const getUrgentIngredientTarget = (
    targets: MustHaveTarget[],
    counts: Record<string, number>,
    remainingSlots: number
  ) => {
    if (targets.length === 0) return null;
    const pending = targets.filter(t => (counts[t.key] || 0) < t.frequency);
    if (pending.length === 0) return null;

    const urgent = pending.find(t => (t.frequency - (counts[t.key] || 0)) >= remainingSlots);
    if (urgent) return urgent;

    return pending.sort((a, b) => (b.frequency - (counts[b.key] || 0)) - (a.frequency - (counts[a.key] || 0)))[0];
  };

  const getConsumedMacrosForDay = (dateKey: string): Macros => {
    const entry = mealLog[dateKey];
    const breakfast = entry?.breakfast?.macros;
    const lunch = entry?.lunch?.macros;
    const dinner = entry?.dinner?.macros;
    return {
      calories: (breakfast?.calories || 0) + (lunch?.calories || 0) + (dinner?.calories || 0),
      protein: (breakfast?.protein || 0) + (lunch?.protein || 0) + (dinner?.protein || 0),
      carbs: (breakfast?.carbs || 0) + (lunch?.carbs || 0) + (dinner?.carbs || 0),
      fat: (breakfast?.fat || 0) + (lunch?.fat || 0) + (dinner?.fat || 0)
    };
  };

  const getRemainingForDay = (dayIndex: number, dailyTargets: Macros) => {
    const adaptiveMacros = userProfile.adaptiveMacros ?? true;
    if (!adaptiveMacros) {
      return {
        remainingCalories: dailyTargets.calories,
        remainingProtein: dailyTargets.protein,
        proteinOverage: false
      };
    }
    const dateKey = getDateKeyForIndex(dayIndex);
    const consumed = getConsumedMacrosForDay(dateKey);
    const proteinOverage = consumed.protein > dailyTargets.protein;
    return {
      remainingCalories: Math.max(0, dailyTargets.calories - consumed.calories),
      remainingProtein: Math.max(0, dailyTargets.protein - consumed.protein),
      proteinOverage
    };
  };

  const buildRecommendationUsageContext = (dishes: Dish[]) => {
    const weeklyDishUsage: Record<string, number> = {};
    const weeklyPrimaryIngredientUsage: Record<string, number> = {};
    const recentCuisines: string[] = [];

    dishes.forEach((dish) => {
      const dishKey = normalizeText(dish.localName || dish.name);
      if (dishKey) {
        weeklyDishUsage[dishKey] = (weeklyDishUsage[dishKey] || 0) + 1;
      }
      const primaryIngredient = normalizeText(dish.primaryIngredient || '');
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

  useEffect(() => {
    // Prune meal logs that no longer match the current plan
    setMealLog(prev => {
      let changed = false;
      const next = { ...prev };
      weekPlan.forEach((dayPlan, idx) => {
        const dateKey = getDateKeyForIndex(idx);
        const dayLog = next[dateKey];
        if (!dayLog) return;
        if (dayLog.breakfast && dayPlan.breakfast?.id !== dayLog.breakfast.dishId) {
          delete dayLog.breakfast;
          changed = true;
        }
        if (dayLog.lunch && dayPlan.lunch?.id !== dayLog.lunch.dishId) {
          delete dayLog.lunch;
          changed = true;
        }
        if (dayLog.dinner && dayPlan.dinner?.id !== dayLog.dinner.dishId) {
          delete dayLog.dinner;
          changed = true;
        }
        if (!dayLog.breakfast && !dayLog.lunch && !dayLog.dinner) {
          delete next[dateKey];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [weekPlan]);

  const toggleMealLogged = (dayIndex: number, mealType: 'breakfast' | 'lunch' | 'dinner', dish: Dish | null) => {
    if (!dish) return;
    const dateKey = getDateKeyForIndex(dayIndex);
    const wasLogged = Boolean(mealLog[dateKey]?.[mealType]);
    void trackEvent('meal_log_toggle', {
      meal_type: mealType,
      action: wasLogged ? 'remove' : 'add',
      dish_id: dish.id,
    });
    setMealLog(prev => {
      const dayLog = { ...(prev[dateKey] || {}) };
      if (dayLog[mealType]) {
        delete dayLog[mealType];
      } else {
        const sides = dish.sides || [];
        const totalMacros: Macros = {
          calories: dish.macros.calories || 0,
          protein: dish.macros.protein || 0,
          carbs: dish.macros.carbs || 0,
          fat: dish.macros.fat || 0
        };
        sides.forEach(side => {
          totalMacros.calories += side.macros.calories || 0;
          totalMacros.protein += side.macros.protein || 0;
          totalMacros.carbs += side.macros.carbs || 0;
          totalMacros.fat += side.macros.fat || 0;
        });
        dayLog[mealType] = {
          dishId: dish.id,
          macros: totalMacros,
          loggedAt: Date.now()
        };
      }
      const next = { ...prev };
      if (Object.keys(dayLog).length === 0) {
        delete next[dateKey];
      } else {
        next[dateKey] = dayLog;
      }
      return next;
    });
  };

  // MOAT LOGIC: Advanced Dish Selection with Macro Awareness
  const getDishFromPool = (pool: Dish[], options: DishPickOptions = {}) => {
    const {
      typeFilter,
      excludeIds = [],
      recentIds = [],
      prioritizePantry = false,
      remainingCalories,
      remainingProtein,
      proteinOverage,
      spicePreference = 'Any',
      mustHaveTargets = [],
      ingredientCounts = {},
      remainingSlots = 0,
      strictMedical = false,
      plannedDishes = [],
      sessionContext = 'weekly_planner'
    } = options;

    let candidates = pool.filter(d => !excludeIds.includes(d.id));
    if (typeFilter) {
      if (typeFilter === 'Breakfast') {
        candidates = candidates.filter(d => d.type === 'Breakfast' || d.type === 'Snack');
      } else if (typeFilter === 'Lunch') {
        candidates = candidates.filter(d => d.type === 'Lunch' || d.type === 'Snack' || d.type === 'Breakfast');
      } else if (typeFilter === 'Dinner') {
        candidates = candidates.filter(d => d.type === 'Dinner');
      }
    }
    if (candidates.length === 0) {
      candidates = pool.filter(d => !excludeIds.includes(d.id));
      if (candidates.length === 0) return null;
    }
    const freshCandidates = candidates.filter(d => !recentIds.includes(d.id));
    let finalPool = freshCandidates.length > 0 ? freshCandidates : candidates;

    if (prioritizePantry && pantryStock.length > 0) {
      const pantryPool = finalPool.filter(d => {
        return d.ingredients.some(ing =>
          pantryStock.some(s => s.name.toLowerCase().includes(ing.name.toLowerCase()) || ing.name.toLowerCase().includes(s.name.toLowerCase()))
        );
      });
      if (pantryPool.length > 0) {
        finalPool = pantryPool;
      }
    }

    const conditions = userProfile.conditions || [];
    if (strictMedical && conditions.length > 0) {
      const needsLowGI = conditions.includes(HealthCondition.Diabetes) || conditions.includes(HealthCondition.PCOS);
      const needsLowSalt = conditions.includes(HealthCondition.Hypertension);
      const strictFiltered = finalPool.filter(dish => {
        if (needsLowGI && dish.glycemicIndex === 'High') return false;
        if (needsLowSalt && dish.flavorProfile === 'Salty') return false;
        return true;
      });
      if (strictFiltered.length > 0) {
        finalPool = strictFiltered;
      }
    }

    if (mustHaveTargets.length > 0 && remainingSlots > 0) {
      const urgentTarget = getUrgentIngredientTarget(mustHaveTargets, ingredientCounts, remainingSlots);
      if (urgentTarget) {
        const requiredPool = finalPool.filter(d => getDishIngredientMatches(d, [urgentTarget]).length > 0);
        if (requiredPool.length > 0) {
          finalPool = requiredPool;
        }
      }
    }

    const rankingProfile = spicePreference !== userProfile.spicePreference && spicePreference !== 'Any'
      ? { ...userProfile, spicePreference }
      : userProfile;
    const recommendationUsage = buildRecommendationUsageContext(plannedDishes);
    const ranked = rankDishesForProfile(finalPool, rankingProfile, {
      mealType: typeFilter,
      recentIds,
      excludeIds,
      pantryStock: pantryStock.map(item => item.name),
      strictMedical,
      remainingCalories,
      remainingProtein,
      proteinOverage,
      prioritizePantry,
      recentCuisines: recommendationUsage.recentCuisines,
      weeklyDishUsage: recommendationUsage.weeklyDishUsage,
      weeklyPrimaryIngredientUsage: recommendationUsage.weeklyPrimaryIngredientUsage,
      sessionContext,
    });

    if (ranked.length === 0) {
      return null;
    }

    const topCandidates = ranked.slice(0, Math.max(3, Math.floor(ranked.length * 0.3)));
    return topCandidates[Math.floor(Math.random() * topCandidates.length)] || ranked[0] || null;
  };

  // The Original "Generate Whole Week" - Now Macro-Aware
  const generatePlan = (targetMode: VibeMode) => {
    void trackEvent('plan_generate', { mode: targetMode });
    setRegenerating(true);
    generateTimeoutRef.current = setTimeout(() => {
      let pool = filterPoolByMode(targetMode);
      if (pool.length < 5) onRequestMoreDishes(targetMode);

      const recentHistory: string[] = [];
      const plannedThisRun: Dish[] = [];
      const dailyTargets = userProfile.dailyTargets;
      const mustHaveTargets = buildMustHaveTargets(userProfile.mustHaveIngredients);
      const ingredientCounts: Record<string, number> = {};
      const totalSlots = (weekPlan.length > 0 ? weekPlan.length : DAYS_OF_WEEK.length) * mealsPerDay;
      let slotsFilled = 0;
      const spicePreference = userProfile.spicePreference || 'Any';
      const strictMedical = userProfile.strictMedical ?? true;

      const newPlan: DayPlan[] = weekPlan.length > 0
        ? weekPlan.map((existingDay, idx) => {
          if (existingDay.isLocked) {
            if (showBreakfast && existingDay.breakfast) {
              incrementIngredientCounts(existingDay.breakfast, mustHaveTargets, ingredientCounts);
              recentHistory.push(existingDay.breakfast.id);
              plannedThisRun.push(existingDay.breakfast);
            }
            if (showLunch && existingDay.lunch) {
              incrementIngredientCounts(existingDay.lunch, mustHaveTargets, ingredientCounts);
              recentHistory.push(existingDay.lunch.id);
              plannedThisRun.push(existingDay.lunch);
            }
            if (existingDay.dinner) {
              incrementIngredientCounts(existingDay.dinner, mustHaveTargets, ingredientCounts);
              recentHistory.push(existingDay.dinner.id);
              plannedThisRun.push(existingDay.dinner);
            }
            slotsFilled += mealsPerDay;
            return existingDay;
          }

          const { remainingCalories, remainingProtein, proteinOverage } = getRemainingForDay(idx, dailyTargets);
          let remainingCals = remainingCalories;
          let remainingProteinLocal = remainingProtein;
          const budgets = getMealBudgets(remainingCals, remainingProteinLocal);
          const dateKey = getDateKeyForIndex(idx);
          const breakfastLogged = !!mealLog[dateKey]?.breakfast;
          const lunchLogged = !!mealLog[dateKey]?.lunch;
          const dinnerLogged = !!mealLog[dateKey]?.dinner;

          const breakfast = showBreakfast
            ? breakfastLogged
              ? existingDay.breakfast
              : getDishFromPool(pool, {
                typeFilter: 'Breakfast',
                excludeIds: [],
                recentIds: recentHistory,
                remainingCalories: budgets.breakfast.calories,
                remainingProtein: budgets.breakfast.protein,
                proteinOverage,
                spicePreference,
                mustHaveTargets,
                ingredientCounts,
                remainingSlots: totalSlots - slotsFilled,
                strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              })
            : null;
          if (breakfast) {
            incrementIngredientCounts(breakfast, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(breakfast);
            recentHistory.push(breakfast.id);
            if (!breakfastLogged) {
              remainingCals -= breakfast.macros.calories || 0;
              remainingProteinLocal -= breakfast.macros.protein || 0;
            }
            if (recentHistory.length > 3) recentHistory.shift();
          }
          if (showBreakfast) {
            slotsFilled += 1;
          }

          const lunch = showLunch
            ? lunchLogged
              ? existingDay.lunch
              : getDishFromPool(pool, {
                typeFilter: 'Lunch',
                excludeIds: [],
                recentIds: recentHistory,
                remainingCalories: budgets.lunch.calories,
                remainingProtein: budgets.lunch.protein,
                proteinOverage,
                spicePreference,
                mustHaveTargets,
                ingredientCounts,
                remainingSlots: totalSlots - slotsFilled,
                strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              })
            : null;
          if (lunch) {
            incrementIngredientCounts(lunch, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(lunch);
            recentHistory.push(lunch.id);
            if (!lunchLogged) {
              remainingCals -= lunch.macros.calories || 0;
              remainingProteinLocal -= lunch.macros.protein || 0;
            }
            if (recentHistory.length > 3) recentHistory.shift();
          }
          if (showLunch) {
            slotsFilled += 1;
          }

          const dinner = dinnerLogged
            ? existingDay.dinner
            : getDishFromPool(pool, {
              typeFilter: 'Dinner',
              excludeIds: [breakfast?.id, lunch?.id].filter(Boolean) as string[],
              recentIds: recentHistory,
              remainingCalories: remainingCals,
              remainingProtein: remainingProteinLocal,
              proteinOverage,
              spicePreference,
              mustHaveTargets,
              ingredientCounts,
              remainingSlots: totalSlots - slotsFilled,
              strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              });
          if (dinner) {
            incrementIngredientCounts(dinner, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(dinner);
            recentHistory.push(dinner.id);
            if (recentHistory.length > 3) recentHistory.shift();
          }
          slotsFilled += 1;

          return { day: DAYS_OF_WEEK[idx], breakfast, lunch, dinner, isLocked: false };
        })
        : DAYS_OF_WEEK.map(day => {
          return { day, breakfast: null, lunch: null, dinner: null, isLocked: false };
        });

      // --- MACRO BALANCING (Post-Generation Pass) ---
      // Iterate again to apply sides if deficits exist
      newPlan.forEach(day => {
        if (day.isLocked) return;

        const totalProtein = (day.breakfast?.macros.protein || 0) + (day.lunch?.macros.protein || 0) + (day.dinner?.macros.protein || 0);
        const totalCals = (day.breakfast?.macros.calories || 0) + (day.lunch?.macros.calories || 0) + (day.dinner?.macros.calories || 0);

        const proteinDeficit = dailyTargets.protein - totalProtein;
        const calDeficit = dailyTargets.calories - totalCals;

        if (proteinDeficit > 15) {
          const deficit: Macros = { protein: proteinDeficit, calories: Math.max(0, calDeficit), carbs: 0, fat: 0 };
          // Prioritize dinner for sides
          const cuisine = day.dinner?.cuisine || day.lunch?.cuisine || day.breakfast?.cuisine;
          const side = getBestPairing(deficit, userProfile.dietaryPreference, cuisine);

          if (side) {
            if (day.dinner) {
              day.dinner.sides = [side];
            } else if (day.lunch) {
              day.lunch.sides = [side];
            } else if (day.breakfast) {
              day.breakfast.sides = [side];
            }
          }
        }
      });

      setWeekPlan(newPlan);
      onPlanUpdate(newPlan);
      setRegenerating(false);
    }, 800);
  };

  // --- NEW FEATURE: MAGIC FILL (Autopilot) - Now Macro-Aware ---
  const handleMagicFill = () => {
    setRegenerating(true);
    magicFillTimeoutRef.current = setTimeout(() => {
      let pool = filterPoolByMode(mode);
      if (pool.length < 3) {
        alert("Not enough approved dishes to auto-fill. Swipe right on more dishes!");
        setRegenerating(false);
        return;
      }

      const todayIdx = new Date().getDay() - 1; // 0=Mon
      const safeTodayIdx = todayIdx < 0 ? 0 : todayIdx;
      const dailyTargets = userProfile.dailyTargets;
      const mustHaveTargets = buildMustHaveTargets(userProfile.mustHaveIngredients);
      const ingredientCounts: Record<string, number> = {};
      const spicePreference = userProfile.spicePreference || 'Any';
      const strictMedical = userProfile.strictMedical ?? true;

      const newPlan = [...weekPlan];
      const recentHistory: string[] = [];
      const plannedThisRun: Dish[] = [];
      const fillIndices = newPlan
        .map((_, idx) => idx)
        .filter(idx => idx >= safeTodayIdx && idx <= safeTodayIdx + 2 && !newPlan[idx]?.isLocked);
      const totalSlots = fillIndices.length * mealsPerDay;
      let slotsFilled = 0;

      // Pre-count existing meals outside fill window or locked within it
      newPlan.forEach((day, idx) => {
        const inFillWindow = idx >= safeTodayIdx && idx <= safeTodayIdx + 2;
        if (!inFillWindow || day.isLocked) {
          if (showBreakfast) {
            incrementIngredientCounts(day.breakfast, mustHaveTargets, ingredientCounts);
            if (day.breakfast) plannedThisRun.push(day.breakfast);
          }
          incrementIngredientCounts(day.lunch, mustHaveTargets, ingredientCounts);
          if (day.lunch) plannedThisRun.push(day.lunch);
          incrementIngredientCounts(day.dinner, mustHaveTargets, ingredientCounts);
          if (day.dinner) plannedThisRun.push(day.dinner);
        }
      });

      // Only fill Today + Next 2 days
      for (let i = 0; i < 7; i++) {
        if (i >= safeTodayIdx && i <= safeTodayIdx + 2) {
          if (i >= newPlan.length) continue; // CRITICAL FIX: Prevent out of bounds
          if (newPlan[i].isLocked) continue;

          const { remainingCalories, remainingProtein, proteinOverage } = getRemainingForDay(i, dailyTargets);
          let remainingCals = remainingCalories;
          let remainingProteinLocal = remainingProtein;
          const budgets = getMealBudgets(remainingCals, remainingProteinLocal);
          const dateKey = getDateKeyForIndex(i);
          const breakfastLogged = !!mealLog[dateKey]?.breakfast;
          const lunchLogged = !!mealLog[dateKey]?.lunch;
          const dinnerLogged = !!mealLog[dateKey]?.dinner;

          // Prioritize Pantry for Magic Fill + Macro awareness
          const breakfast = showBreakfast
            ? breakfastLogged
              ? newPlan[i].breakfast
              : getDishFromPool(pool, {
                typeFilter: 'Breakfast',
                excludeIds: [],
                recentIds: recentHistory,
                prioritizePantry: true,
                remainingCalories: budgets.breakfast.calories,
                remainingProtein: budgets.breakfast.protein,
                proteinOverage,
                spicePreference,
                mustHaveTargets,
                ingredientCounts,
                remainingSlots: totalSlots - slotsFilled,
                strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              })
            : null;
          if (breakfast) {
            incrementIngredientCounts(breakfast, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(breakfast);
            recentHistory.push(breakfast.id);
            if (!breakfastLogged) {
              remainingCals -= breakfast.macros.calories || 0;
              remainingProteinLocal -= breakfast.macros.protein || 0;
            }
          }
          if (showBreakfast) {
            slotsFilled += 1;
          }

          const lunch = showLunch
            ? lunchLogged
              ? newPlan[i].lunch
              : getDishFromPool(pool, {
                typeFilter: 'Lunch',
                excludeIds: [],
                recentIds: recentHistory,
                prioritizePantry: true,
                remainingCalories: budgets.lunch.calories,
                remainingProtein: budgets.lunch.protein,
                proteinOverage,
                spicePreference,
                mustHaveTargets,
                ingredientCounts,
                remainingSlots: totalSlots - slotsFilled,
                strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              })
            : null;
          if (lunch) {
            incrementIngredientCounts(lunch, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(lunch);
            recentHistory.push(lunch.id);
            if (!lunchLogged) {
              remainingCals -= lunch.macros.calories || 0;
              remainingProteinLocal -= lunch.macros.protein || 0;
            }
          }
          if (showLunch) {
            slotsFilled += 1;
          }

          const dinner = dinnerLogged
            ? newPlan[i].dinner
            : getDishFromPool(pool, {
              typeFilter: 'Dinner',
              excludeIds: [breakfast?.id, lunch?.id].filter(Boolean) as string[],
              recentIds: recentHistory,
              prioritizePantry: true,
              remainingCalories: remainingCals,
              remainingProtein: remainingProteinLocal,
              proteinOverage,
              spicePreference,
              mustHaveTargets,
              ingredientCounts,
              remainingSlots: totalSlots - slotsFilled,
              strictMedical,
                plannedDishes: plannedThisRun,
                sessionContext: 'weekly_planner'
              });
          if (dinner) {
            incrementIngredientCounts(dinner, mustHaveTargets, ingredientCounts);
            plannedThisRun.push(dinner);
            recentHistory.push(dinner.id);
          }
          slotsFilled += 1;

          // --- MAGIC FILL MACRO CHECK ---
          const totalProtein = (breakfast?.macros.protein || 0) + (lunch?.macros.protein || 0) + (dinner?.macros.protein || 0);
          const totalCals = (breakfast?.macros.calories || 0) + (lunch?.macros.calories || 0) + (dinner?.macros.calories || 0);

          if (dailyTargets.protein - totalProtein > 15) {
            const side = getBestPairing(
              { protein: dailyTargets.protein - totalProtein, calories: dailyTargets.calories - totalCals, carbs: 0, fat: 0 },
              userProfile.dietaryPreference,
              dinner?.cuisine
            );
            if (side && dinner) dinner.sides = [side];
            else if (side && lunch) lunch.sides = [side];
            else if (side && breakfast) breakfast.sides = [side];
          }

          newPlan[i] = { ...newPlan[i], breakfast, lunch, dinner };
        }
      }
      setWeekPlan(newPlan);
      onPlanUpdate(newPlan);
      setRegenerating(false);
    }, 600);
  };

  const filterPoolByMode = (targetMode: VibeMode) => {
    let pool = [...approvedDishes];
    if (targetMode === 'Strict') {
      pool = pool.filter(d =>
        // BOUNTY FIX: Defensive null check for macros
        (d.macros?.calories || 0) <= (userProfile.dailyTargets.calories / 2)
      );
    } else if (targetMode === 'Comfort') {
      const staples = pool.filter(d => d.isStaple);
      if (staples.length > 0) pool = [...pool, ...staples, ...staples];
    }
    return pool.length > 0 ? pool : approvedDishes;
  };

  const handleSwapSlot = (dayIndex: number, type: 'breakfast' | 'lunch' | 'dinner') => {
    if (weekPlan[dayIndex].isLocked) return;

    void trackEvent('plan_swap', { day_index: dayIndex, meal_type: type });
    setSwappingSlot({ dayIndex, type });
    swapTimeoutRef.current = setTimeout(() => {
      const pool = filterPoolByMode(mode);
      const currentDay = weekPlan[dayIndex];
      const excludeIds = [currentDay.breakfast?.id, currentDay.lunch?.id, currentDay.dinner?.id].filter(Boolean) as string[];

      const targetType = type === 'breakfast' ? 'Breakfast' : type === 'lunch' ? 'Lunch' : 'Dinner';
      const mustHaveTargets = buildMustHaveTargets(userProfile.mustHaveIngredients);
      const ingredientCounts: Record<string, number> = {};
      const plannedThisRun: Dish[] = [];
      weekPlan.forEach((day, idx) => {
        if (idx === dayIndex) {
          if (type !== 'breakfast') {
            incrementIngredientCounts(day.breakfast, mustHaveTargets, ingredientCounts);
            if (day.breakfast) plannedThisRun.push(day.breakfast);
          }
          if (type !== 'lunch') {
            incrementIngredientCounts(day.lunch, mustHaveTargets, ingredientCounts);
          if (day.lunch) plannedThisRun.push(day.lunch);
          }
          if (type !== 'dinner') {
            incrementIngredientCounts(day.dinner, mustHaveTargets, ingredientCounts);
          if (day.dinner) plannedThisRun.push(day.dinner);
          }
          return;
        }
        if (showBreakfast) {
          incrementIngredientCounts(day.breakfast, mustHaveTargets, ingredientCounts);
            if (day.breakfast) plannedThisRun.push(day.breakfast);
        }
        incrementIngredientCounts(day.lunch, mustHaveTargets, ingredientCounts);
          if (day.lunch) plannedThisRun.push(day.lunch);
        incrementIngredientCounts(day.dinner, mustHaveTargets, ingredientCounts);
          if (day.dinner) plannedThisRun.push(day.dinner);
      });

      const newDish = getDishFromPool(pool, {
        typeFilter: targetType,
        excludeIds,
        spicePreference: userProfile.spicePreference || 'Any',
        mustHaveTargets,
        ingredientCounts,
        remainingSlots: 1,
        strictMedical: userProfile.strictMedical ?? true,
        plannedDishes: plannedThisRun,
        sessionContext: 'weekly_planner'
      }) || getDishFromPool(pool, {
        excludeIds,
        spicePreference: userProfile.spicePreference || 'Any',
        mustHaveTargets,
        ingredientCounts,
        remainingSlots: 1,
        strictMedical: userProfile.strictMedical ?? true,
        plannedDishes: plannedThisRun,
        sessionContext: 'weekly_planner'
      });

      const newPlan = [...weekPlan];
      newPlan[dayIndex] = { ...newPlan[dayIndex], [type]: newDish };

      setWeekPlan(newPlan);
      onPlanUpdate(newPlan);
      setSwappingSlot(null);
    }, 500);
  };

  const handleLeftovers = (dayIndex: number) => {
    if (dayIndex === 0 || weekPlan[dayIndex].isLocked) return;
    const prevDinner = weekPlan[dayIndex - 1].dinner;
    if (!prevDinner) return;

    void trackEvent('plan_leftovers', { day_index: dayIndex });
    const newPlan = [...weekPlan];
    newPlan[dayIndex] = {
      ...newPlan[dayIndex],
      lunch: {
        ...prevDinner,
        name: `${prevDinner.name} (Leftovers)`,
        localName: "Reheated"
      }
    };
    setWeekPlan(newPlan);
    onPlanUpdate(newPlan);
  };

  const handleClearWeek = () => {
    if (confirm("Reset the entire week? This unlocks all days and clears meals.")) {
      void trackEvent('plan_clear');
      const blankPlan = DAYS_OF_WEEK.map(day => ({ day, breakfast: null, lunch: null, dinner: null, isLocked: false }));
      setWeekPlan(blankPlan);
      onPlanUpdate(blankPlan);
    }
  };

  const toggleLock = (index: number) => {
    const newPlan = [...weekPlan];
    newPlan[index] = { ...newPlan[index], isLocked: !newPlan[index].isLocked };
    setWeekPlan(newPlan);
    onPlanUpdate(newPlan);
    void trackEvent('plan_lock_toggle', { day_index: index, locked: newPlan[index].isLocked ? 1 : 0 });
  };

  const handleModeChange = (newMode: VibeMode) => {
    setMode(newMode);
    void trackEvent('plan_mode_change', { mode: newMode });
    // When changing modes, we usually want to regenerate NON-LOCKED days
    generatePlan(newMode);
  };

  const mondayAlignedTodayIndex = weekPlan.length > 0
    ? (new Date().getDay() + 6) % weekPlan.length
    : 0;
  const todayPlan = weekPlan[mondayAlignedTodayIndex] || null;
  const tomorrowPlan = weekPlan[(mondayAlignedTodayIndex + 1) % Math.max(weekPlan.length, 1)] || null;
  const summarizeMeals = (day: DayPlan | null) =>
    [
      day?.breakfast ? `Breakfast: ${day.breakfast.localName || day.breakfast.name}` : null,
      day?.lunch ? `Lunch: ${day.lunch.localName || day.lunch.name}` : null,
      day?.dinner ? `Dinner: ${day.dinner.localName || day.dinner.name}` : null,
    ].filter(Boolean) as string[];
  const todayMeals = summarizeMeals(todayPlan);
  const tomorrowMeals = summarizeMeals(tomorrowPlan);
  const hasTodayMeals = todayMeals.length > 0;

  const openCookDelegate = (scope: 'today' | 'week') => {
    if (scope === 'today') {
      if (!todayPlan || !hasTodayMeals) {
        return;
      }
      void trackEvent('plan_delegate_open', { scope: 'today' });
      setDelegateModalConfig({
        plan: [todayPlan],
        title: 'Send to Cook',
        contextLabel: `${todayPlan.day} brief`,
        notePlaceholder: 'Add today\'s changes. Example: less oil, no onion-garlic, make extra roti.',
        primaryActionLabel: 'Send Today\'s Brief',
      });
      return;
    }

    void trackEvent('plan_delegate_open', { scope: 'week' });
    setDelegateModalConfig({
      plan: weekPlan,
      title: 'Weekly Cook Brief',
      contextLabel: 'Full week handoff',
      notePlaceholder: 'Add any standing instructions for the cook this week.',
      primaryActionLabel: 'Send Weekly Brief',
    });
  };

  // --- NEW FEATURE: SHARE LINK ---
  const handleCopyLink = () => {
    // Serialize plan to base64 with robust unicode handling
    const jsonString = JSON.stringify(weekPlan);
    const data = btoa(encodeURIComponent(jsonString));
    const url = `${window.location.origin}${window.location.pathname}?view=cook&data=${encodeURIComponent(data)}`;

    navigator.clipboard.writeText(url).then(() => {
      setShowLinkCopied(true);
      setTimeout(() => setShowLinkCopied(false), 2000);
    });
    void trackEvent('plan_share_link');
  };

  const handlePublishPlan = () => {
    void trackEvent('plan_publish');
    onPublish();
  };

  // --- COOK BRIDGE (WhatsApp + Audio) ---
  const handleWhatsAppShare = async () => {
    void trackEvent('plan_share_whatsapp_start');
    setIsGeneratingText(true);
    try {
      // 1. Generate Hindi Instructions via Gemini
      const aiInstructions = await generateCookInstructions(weekPlan, userProfile);

      // 2. Fallback if AI fails
      let message = aiInstructions || `Kitchen Orders\n\n`;

      if (!aiInstructions) {
        // Manual fallback format
        weekPlan.forEach(d => {
          if (!d.breakfast && !d.lunch && !d.dinner) return;
          message += `*${d.day}*\n`;
          if (d.breakfast) message += `Breakfast: ${d.breakfast.localName || d.breakfast.name}\n`;
          if (d.lunch) message += `Lunch: ${d.lunch.localName || d.lunch.name}\n`;
          if (d.dinner) message += `Dinner: ${d.dinner.localName || d.dinner.name}\n`;
          message += `\n`;
        });
        message += `(AI Generation Failed - Sending Manual List)`;
      }

      // 3. Open WhatsApp
      const url = `https://wa.me/?text=${encodeURIComponent(message)}`;

      // WhatsApp URL max length safety check
      if (url.length > 2000) {
        try {
          await navigator.clipboard.writeText(message);
          alert("Message is too long for direct link. Copied to clipboard! Open WhatsApp and paste it.");
        } catch (err) {
          alert("Message is too long and clipboard access failed.");
        }
      } else {
        window.open(url, '_blank');
      }
    } catch (e) {
      alert("Failed to generate instructions");
    } finally {
      setIsGeneratingText(false);
    }
  };

  const handleAudioBriefing = async () => {
    if (audioUrl) {
      // Toggle play if already exists? For now just replay.
      const audio = new Audio(audioUrl);
      audio.play();
      return;
    }

    setIsGeneratingAudio(true);
    try {
      const base64Audio = await generateCookAudio(weekPlan);
      if (base64Audio) {
        const blob = await (await fetch(`data:audio/wav;base64,${base64Audio}`)).blob();
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);
        const audio = new Audio(url);
        audio.play();
      } else {
        alert("Could not generate audio instructions. Try again.");
      }
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-paper relative">
      {/* Header */}
      <div className="p-4 bg-paper border-b-2 border-ink sticky top-0 z-20">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-2xl font-black uppercase text-ink">Weekly Plan</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handleClearWeek}
              className="text-[10px] font-bold uppercase text-red-500 hover:text-red-700 flex items-center gap-1 border border-red-200 bg-red-50 px-2 py-1"
            >
              <Eraser size={12} /> Clear Plan
            </button>
          </div>
        </div>

        {/* Magic Fill Banner */}
        {/* Magic Fill Banner - Refined */}
        <button
          onClick={handleMagicFill}
          disabled={regenerating}
          className="w-full mb-4 group relative overflow-hidden bg-white border-2 border-brand-200 hover:border-brand-500 rounded-xl p-4 flex items-center justify-between shadow-sm hover:shadow-md transition-all active:scale-[0.99]"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-brand-50/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />

          <div className="flex items-center gap-3 relative z-10">
            <div className={`w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center text-brand-600 ${regenerating ? 'animate-pulse' : ''}`}>
              <Sparkles size={20} className={regenerating ? 'animate-spin' : ''} />
            </div>
            <div className="text-left">
              <span className="block font-bold text-gray-900 text-sm">Kitchen Autopilot</span>
              <span className="block text-xs text-brand-600 font-medium">Auto-plan next 3 days</span>
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-1.5 text-brand-600 bg-brand-50 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider group-hover:bg-brand-500 group-hover:text-white transition-colors">
            Run <Zap size={12} className="fill-current" />
          </div>
        </button>

        <div className="flex gap-2">
          {(['Strict', 'Comfort', 'Explorer'] as VibeMode[]).map((m) => (
            <button
              key={m}
              onClick={() => handleModeChange(m)}
              className={`flex-1 py-2 font-mono text-xs font-bold uppercase border-2 transition-all ${mode === m ? 'bg-ink text-white border-ink shadow-hard-sm' : 'bg-white text-gray-500 border-gray-300'
                }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="mt-4 rounded-2xl border-2 border-ink bg-ink p-4 text-white shadow-hard-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-brand-300">Today card</p>
              <h3 className="mt-2 text-2xl font-black uppercase tracking-tight">
                What to make today
              </h3>
              <p className="mt-2 max-w-xl text-sm text-white/70">
                Review today&apos;s meals, add cook notes, and send a WhatsApp brief in the right language.
              </p>
            </div>
            <div className="rounded-full border border-white/10 bg-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/70">
              {todayPlan?.day || 'Today'}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-[1.4fr,1fr]">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              {hasTodayMeals ? (
                <div className="space-y-2">
                  {todayMeals.map((meal) => (
                    <div key={meal} className="rounded-xl border border-white/10 bg-black/10 px-3 py-3 text-sm font-medium">
                      {meal}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/15 bg-black/10 px-4 py-5 text-sm text-white/70">
                  Today is not planned yet. Use Kitchen Autopilot or swap dishes into the plan first.
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => openCookDelegate('today')}
                  disabled={!hasTodayMeals}
                  className="rounded-full border-2 border-[#128C7E] bg-[#25D366] px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white shadow-hard-sm transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <MessageCircle size={16} fill="currentColor" />
                    Send to cook
                  </span>
                </button>
                <button
                  onClick={hasTodayMeals ? onPublish : handleMagicFill}
                  className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-white/15"
                >
                  {hasTodayMeals ? 'Open grocery receipt' : 'Auto-fill week'}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-brand-300">Tomorrow prep</p>
              {tomorrowMeals.length > 0 ? (
                <div className="mt-3 space-y-2 text-sm text-white/80">
                  {tomorrowMeals.slice(0, 2).map((meal) => (
                    <div key={meal} className="rounded-xl border border-white/10 bg-black/10 px-3 py-3">
                      {meal}
                    </div>
                  ))}
                  <p className="pt-1 text-xs text-white/55">
                    Good time to add prep notes for soaking, marination, or ingredient swaps before the cook handoff.
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-white/60">
                  Tomorrow is still open. Once the week is planned, this card can surface tomorrow&apos;s prep work too.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-40 md:pb-24">
        <SavedRecipeInbox userProfile={userProfile} />
        {regenerating && weekPlan.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-ink animate-pulse">
            <RefreshCw className="w-12 h-12 animate-spin mb-4" strokeWidth={1.5} />
            <p className="font-mono text-sm uppercase tracking-widest">Planning meals...</p>
          </div>
        ) : (
          weekPlan.map((dayPlan, idx) => {
            const dateKey = getDateKeyForIndex(idx);
            const dayLog = mealLog[dateKey];
            const breakfastLogged = !!dayLog?.breakfast;
            const lunchLogged = !!dayLog?.lunch;
            const dinnerLogged = !!dayLog?.dinner;
            const remaining = getRemainingForDay(idx, userProfile.dailyTargets);
            const showAdaptiveMacros = userProfile.adaptiveMacros ?? true;
            return (
              <div key={dayPlan.day} className={`bg-white rounded-xl border border-gray-200 shadow-sm relative overflow-hidden transition-all hover:shadow-md ${dayPlan.isLocked ? 'ring-2 ring-brand-500 ring-offset-2' : ''}`}>
                {/* Day Header */}
                <div className={`px-4 py-3 flex justify-between items-center bg-gradient-to-r ${dayPlan.isLocked ? 'from-brand-600 to-brand-500' : 'from-gray-50 to-white border-b border-gray-100'}`}>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className={`text-lg font-black uppercase tracking-tight ${dayPlan.isLocked ? 'text-white' : 'text-gray-900'}`}>{dayPlan.day.substring(0, 3)}</span>
                      <span className={`text-[10px] font-mono uppercase tracking-wider ${dayPlan.isLocked ? 'text-brand-100' : 'text-gray-400'}`}>
                        • {dayPlan.day}
                      </span>
                    </div>
                    {showAdaptiveMacros && (
                      <span className={`text-[10px] font-mono uppercase tracking-wider ${dayPlan.isLocked ? 'text-brand-100/80' : 'text-gray-500'}`}>
                        Remaining {remaining.remainingCalories} kcal • {remaining.remainingProtein}g P
                      </span>
                    )}
                  </div>

                  <button
                    onClick={() => toggleLock(idx)}
                    className={`p-1.5 rounded-full transition-colors ${dayPlan.isLocked ? 'text-white hover:bg-white/20' : 'text-gray-300 hover:text-gray-600 hover:bg-gray-100'}`}
                  >
                    {dayPlan.isLocked ? <Lock size={14} /> : <Unlock size={14} />}
                  </button>
                </div>

                <div className="p-0 relative">
                  {/* Locked Overlay Hint */}
                  {dayPlan.isLocked && (
                    <div className="absolute inset-0 bg-white/5 z-10 pointer-events-none flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                      <Lock size={48} className="text-brand-500/10" />
                    </div>
                  )}

                  {showBreakfast && (
                    <div className="flex group border-b border-gray-100 min-h-[5rem]">
                      <div className="w-14 bg-gray-50/50 flex flex-col items-center justify-center gap-1 border-r border-gray-100">
                        <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">Breakfast</span>
                        <Sun size={14} className="text-yellow-400" />
                      </div>
                      <div className="flex-1 p-3 flex justify-between items-center">
                        <div className="flex-1 min-w-0 pr-3">
                          {dayPlan.breakfast ? (
                            <div onClick={() => onDishClick(dayPlan.breakfast!)} className="cursor-pointer hover:bg-gray-50 -ml-2 p-2 rounded-lg transition-colors group/dish">
                              <p className="font-bold text-gray-800 leading-tight truncate group-hover/dish:text-brand-600 transition-colors">{dayPlan.breakfast.name}</p>
                              <p className="text-xs text-gray-500 mt-0.5 truncate">{dayPlan.breakfast.localName}</p>
                              {getMealSuggestion(dayPlan.breakfast.name) && (
                                <p className="text-[10px] text-brand-600 mt-1 font-medium">
                                  → {getMealSuggestion(dayPlan.breakfast.name)}
                                </p>
                              )}
                              {dayPlan.breakfast.sides?.map(side => (
                                <div key={side.id} className="mt-1 flex items-center gap-1 text-[10px] text-green-600 bg-green-50 px-1.5 py-0.5 rounded w-fit">
                                  + {side.name} ({side.macros.protein}g P)
                                </div>
                              ))}
                            </div>
                          ) : (
                            <button
                              onClick={() => handleSwapSlot(idx, 'breakfast')}
                              className="w-full border-2 border-dashed border-gray-200 rounded-lg py-2 flex items-center justify-center gap-2 text-gray-400 hover:text-brand-600 hover:border-brand-300 hover:bg-brand-50 transition-all font-mono text-[10px] uppercase tracking-wider"
                            >
                              + Plan Breakfast
                            </button>
                          )}
                        </div>

                        <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!dayPlan.isLocked && (
                            <button
                              onClick={() => handleSwapSlot(idx, 'breakfast')}
                              className="p-1.5 hover:bg-gray-100 rounded-md transition text-gray-400 hover:text-brand-600"
                              title="Swap Dish"
                              disabled={!!swappingSlot}
                            >
                              <RotateCw size={14} className={swappingSlot?.dayIndex === idx && swappingSlot?.type === 'breakfast' ? 'animate-spin text-brand-600' : ''} />
                            </button>
                          )}
                          {dayPlan.breakfast && (
                            <button
                              onClick={() => toggleMealLogged(idx, 'breakfast', dayPlan.breakfast)}
                              className={`p-1.5 rounded-md transition ${breakfastLogged ? 'bg-green-50 text-green-600' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
                              title={breakfastLogged ? 'Logged as eaten' : 'Mark as eaten'}
                            >
                              {breakfastLogged ? <CheckSquare size={14} /> : <Square size={14} />}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {showLunch && (
                    <>
                      {/* Lunch Slot */}
                      <div className="flex group border-b border-gray-100 min-h-[5rem]">
                        <div className="w-14 bg-gray-50/50 flex flex-col items-center justify-center gap-1 border-r border-gray-100">
                          <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">Lunch</span>
                          <Zap size={14} className="text-orange-300" />
                        </div>
                        <div className="flex-1 p-3 flex justify-between items-center">
                          <div className="flex-1 min-w-0 pr-3">
                            {dayPlan.lunch ? (
                              <div onClick={() => onDishClick(dayPlan.lunch!)} className="cursor-pointer hover:bg-gray-50 -ml-2 p-2 rounded-lg transition-colors group/dish">
                                <p className="font-bold text-gray-800 leading-tight truncate group-hover/dish:text-brand-600 transition-colors">{dayPlan.lunch.name}</p>
                                <p className="text-xs text-gray-500 mt-0.5 truncate">{dayPlan.lunch.localName}</p>
                                {/* Accompaniment Suggestion */}
                                {getMealSuggestion(dayPlan.lunch.name) && (
                                  <p className="text-[10px] text-brand-600 mt-1 font-medium">
                                    → {getMealSuggestion(dayPlan.lunch.name)}
                                  </p>
                                )}
                                {/* Side Dish Display */}
                                {dayPlan.lunch.sides?.map(side => (
                                  <div key={side.id} className="mt-1 flex items-center gap-1 text-[10px] text-green-600 bg-green-50 px-1.5 py-0.5 rounded w-fit">
                                    + {side.name} ({side.macros.protein}g P)
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <button
                                onClick={() => handleSwapSlot(idx, 'lunch')}
                                className="w-full border-2 border-dashed border-gray-200 rounded-lg py-2 flex items-center justify-center gap-2 text-gray-400 hover:text-brand-600 hover:border-brand-300 hover:bg-brand-50 transition-all font-mono text-[10px] uppercase tracking-wider"
                              >
                                + Plan Lunch
                              </button>
                            )}
                          </div>

                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            {/* Leftover Button */}
                            {idx > 0 && weekPlan[idx - 1].dinner && !dayPlan.lunch && !dayPlan.isLocked && (
                              <button
                                onClick={() => handleLeftovers(idx)}
                                className="p-1.5 hover:bg-orange-50 text-orange-400 hover:text-orange-600 rounded-md transition"
                                title="Eat Leftovers"
                              >
                                <ArrowDownCircle size={14} />
                              </button>
                            )}
                            {!dayPlan.isLocked && (
                              <button
                                onClick={() => handleSwapSlot(idx, 'lunch')}
                                className="p-1.5 hover:bg-gray-100 rounded-md transition text-gray-400 hover:text-brand-600"
                                title="Swap Dish"
                                disabled={!!swappingSlot}
                              >
                                <RotateCw size={14} className={swappingSlot?.dayIndex === idx && swappingSlot?.type === 'lunch' ? 'animate-spin text-brand-600' : ''} />
                              </button>
                            )}
                            {dayPlan.lunch && (
                              <button
                                onClick={() => toggleMealLogged(idx, 'lunch', dayPlan.lunch)}
                                className={`p-1.5 rounded-md transition ${lunchLogged ? 'bg-green-50 text-green-600' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
                                title={lunchLogged ? 'Logged as eaten' : 'Mark as eaten'}
                              >
                                {lunchLogged ? <CheckSquare size={14} /> : <Square size={14} />}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                    </>
                  )}

                  {/* Dinner Slot */}
                  <div className="flex group min-h-[5rem]">
                    <div className="w-14 bg-gray-50/50 flex flex-col items-center justify-center gap-1 border-r border-gray-100">
                      <span className="text-[10px] font-bold uppercase text-gray-400 tracking-wider">Dinner</span>
                      <Coffee size={14} className="text-indigo-300" />
                    </div>
                    <div className="flex-1 p-3 flex justify-between items-center">
                      <div className="flex-1 min-w-0 pr-3">
                        {dayPlan.dinner ? (
                          <div onClick={() => onDishClick(dayPlan.dinner!)} className="cursor-pointer hover:bg-gray-50 -ml-2 p-2 rounded-lg transition-colors group/dish">
                            <p className="font-bold text-gray-800 leading-tight truncate group-hover/dish:text-brand-600 transition-colors">{dayPlan.dinner.name}</p>
                            <p className="text-xs text-gray-500 mt-0.5 truncate">{dayPlan.dinner.localName}</p>
                            {/* Accompaniment Suggestion */}
                            {getMealSuggestion(dayPlan.dinner.name) && (
                              <p className="text-[10px] text-brand-600 mt-1 font-medium">
                                → {getMealSuggestion(dayPlan.dinner.name)}
                              </p>
                            )}
                            {/* Side Dish Display */}
                            {dayPlan.dinner.sides?.map(side => (
                              <div key={side.id} className="mt-1 flex items-center gap-1 text-[10px] text-green-600 bg-green-50 px-1.5 py-0.5 rounded w-fit">
                                + {side.name} ({side.macros.protein}g P)
                              </div>
                            ))}
                          </div>
                        ) : (
                          <button
                            onClick={() => handleSwapSlot(idx, 'dinner')}
                            className="w-full border-2 border-dashed border-gray-200 rounded-lg py-2 flex items-center justify-center gap-2 text-gray-400 hover:text-brand-600 hover:border-brand-300 hover:bg-brand-50 transition-all font-mono text-[10px] uppercase tracking-wider"
                          >
                            + Plan Dinner
                          </button>
                        )}
                      </div>

                      <div className="opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                        {!dayPlan.isLocked && (
                          <button
                            onClick={() => handleSwapSlot(idx, 'dinner')}
                            className="p-1.5 hover:bg-gray-100 rounded-md transition text-gray-400 hover:text-brand-600"
                            title="Swap Dish"
                            disabled={!!swappingSlot}
                          >
                            <RotateCw size={14} className={swappingSlot?.dayIndex === idx && swappingSlot?.type === 'dinner' ? 'animate-spin text-brand-600' : ''} />
                          </button>
                        )}
                        {dayPlan.dinner && (
                          <button
                            onClick={() => toggleMealLogged(idx, 'dinner', dayPlan.dinner)}
                            className={`p-1.5 rounded-md transition ${dinnerLogged ? 'bg-green-50 text-green-600' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
                            title={dinnerLogged ? 'Logged as eaten' : 'Mark as eaten'}
                          >
                            {dinnerLogged ? <CheckSquare size={14} /> : <Square size={14} />}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* FABs */}
      <div className="fixed md:absolute bottom-28 md:bottom-24 right-4 md:right-6 flex flex-col gap-4 items-end pointer-events-none z-40">
        <div className="flex flex-col gap-4 pointer-events-auto">
          {/* DELEGATE BUTTON */}
          {/* DELEGATE BUTTON */}
          {/* DELEGATE BUTTON - WHATSAPP STYLE */}
          <button
            onClick={() => openCookDelegate('week')}
            className="group bg-[#25D366] text-white px-4 py-3 h-14 flex items-center justify-center gap-2 border-2 border-[#128C7E] shadow-hard hover:translate-y-1 hover:shadow-none transition-all rounded-full hover:brightness-105"
            title="Send Weekly Instructions to Cook"
          >
            <MessageCircle size={24} fill="white" className="drop-shadow-sm" />
            <span className="font-bold uppercase text-[12px] tracking-wide">
              Weekly Brief
            </span>
          </button>

          {/* SHARELINK BUTTON */}
          <button
            onClick={handleCopyLink}
            className="bg-white text-ink px-5 py-3 border-2 border-ink shadow-hard hover:translate-y-1 hover:shadow-none transition-all active:bg-gray-100 flex items-center gap-2 font-bold uppercase rounded-full"
          >
            {showLinkCopied ? <CheckSquare size={18} /> : <LinkIcon size={18} />}
            {showLinkCopied ? "Copied" : "Link"}
          </button>

          <button
            onClick={handlePublishPlan}
            className="bg-ink text-white px-5 py-3 border-2 border-ink shadow-hard hover:translate-y-1 hover:shadow-none transition-all active:bg-gray-800 flex items-center gap-2 font-bold uppercase rounded-full"
          >
            <Send size={18} /> Shop Ingredients
          </button>
        </div>
      </div>

      {delegateModalConfig && (
        <DelegateModal
          plan={delegateModalConfig.plan}
          userProfile={userProfile}
          title={delegateModalConfig.title}
          contextLabel={delegateModalConfig.contextLabel}
          notePlaceholder={delegateModalConfig.notePlaceholder}
          primaryActionLabel={delegateModalConfig.primaryActionLabel}
          onClose={() => setDelegateModalConfig(null)}
        />
      )}
    </div>
  );
};

export default WeeklyPlanner;

