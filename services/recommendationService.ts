import { Allergen, Dish, HealthCondition, UserProfile } from '../types';
import { recommendationConfig } from './recommendationConfig';
import {
  prefersHigherProtein,
  prefersHigherSatiety,
  prefersLowSodium,
  prefersReducedSweetBreakfasts,
  prefersTighterGlycemicControl,
} from './healthProfileService';
import {
  buildRecommendationSignalTokens,
  normalizeRecommendationValue,
  recommendationDishKey,
} from './recommendationFeedbackService';

export type RecommendationSource =
  | 'approved'
  | 'cached'
  | 'pinecone'
  | 'starter'
  | 'generated'
  | 'unknown';

export interface RecommendationCandidate {
  dish: Dish;
  source: RecommendationSource;
  retrievalScore?: number;
  rerankScore?: number;
  namespace?: string;
  queryVariant?: string;
  filterApplied?: string[];
  reasonTags?: string[];
  preRerankRank?: number;
  postRerankRank?: number;
  score?: number;
}

export interface RecommendationRankOptions {
  mealType?: Dish['type'];
  recentIds?: string[];
  recentCuisines?: string[];
  excludeIds?: string[];
  pantryStock?: string[];
  strictMedical?: boolean;
  usageCounts?: Record<string, number>;
  preferredIds?: Iterable<string>;
  order?: Record<string, number>;
  remainingCalories?: number;
  remainingProtein?: number;
  proteinOverage?: boolean;
  prioritizePantry?: boolean;
  mustHaveIngredients?: string[];
  sessionContext?: string;
  candidateSource?: RecommendationSource;
  weeklyDishUsage?: Record<string, number>;
  weeklyPrimaryIngredientUsage?: Record<string, number>;
}

const ranking = recommendationConfig.ranking;

const sourcePriority: Record<RecommendationSource, number> = {
  approved: 0,
  cached: 1,
  pinecone: 2,
  starter: 3,
  generated: 4,
  unknown: 5,
};

export const rankDishesForProfile = (
  dishes: Dish[],
  profile: UserProfile,
  options: RecommendationRankOptions = {},
): Dish[] => {
  return rankRecommendationCandidates(
    dishes.map((dish) => ({
      dish,
      source: options.candidateSource || 'unknown',
    })),
    profile,
    options,
  ).map((candidate) => candidate.dish);
};

export const rankRecommendationCandidates = (
  candidates: RecommendationCandidate[],
  profile: UserProfile,
  options: RecommendationRankOptions = {},
): RecommendationCandidate[] => {
  if (candidates.length === 0) {
    return [];
  }

  const blocked = new Set((options.excludeIds || []).map(normalizeRecommendationValue));
  const recent = new Set(
    [
      ...(options.recentIds || []),
      ...(profile.recommendationSignals?.recentDishKeys || []),
    ].map(normalizeRecommendationValue),
  );

  const basePool = dedupeRecommendationCandidates(
    candidates.filter((candidate) => {
      const dish = candidate.dish;
      const key = recommendationDishKey(dish);
      if (!key || blocked.has(key) || blocked.has(normalizeRecommendationValue(dish.id))) {
        return false;
      }
      if (options.mealType && options.mealType !== 'Breakfast' && (dish.type === 'Breakfast' || dish.type === 'Snack')) {
        return false;
      }
      if (!options.mealType && (profile.mealsPerDay || 2) <= 2 && (dish.type === 'Breakfast' || dish.type === 'Snack')) {
        return false;
      }
      return true;
    }),
  );
  if (basePool.length === 0) {
    return [];
  }

  const dietCompatible = basePool.filter((candidate) =>
    matchesDietaryPreference(candidate.dish, profile.dietaryPreference),
  );
  const dietPool = dietCompatible.length > 0 ? dietCompatible : basePool;

  const medicallySafe = options.strictMedical
    ? dietPool.filter((candidate) => passesStrictMedical(candidate.dish, profile.conditions || []))
    : dietPool;
  const scopedPool = medicallySafe.length > 0 ? medicallySafe : dietPool;

  const exactTypeMatches = options.mealType
    ? scopedPool.filter((candidate) => candidate.dish.type === options.mealType)
    : scopedPool;
  const pool = exactTypeMatches.length > 0 ? exactTypeMatches : scopedPool;
  const preferredIds = new Set(Array.from(options.preferredIds || []));

  return [...pool]
    .map((candidate) => {
      const evaluated = scoreRecommendationCandidate(
        candidate,
        profile,
        { ...options, recentIds: Array.from(recent) },
        preferredIds,
      );
      return {
        ...candidate,
        rerankScore: evaluated.score,
        reasonTags: evaluated.reasonTags,
      };
    })
    .sort((left, right) => {
      const scoreCompare = (right.rerankScore || 0) - (left.rerankScore || 0);
      if (scoreCompare !== 0) {
        return scoreCompare;
      }

      const sourceCompare = sourcePriority[left.source || 'unknown'] - sourcePriority[right.source || 'unknown'];
      if (sourceCompare !== 0) {
        return sourceCompare;
      }

      const usageCompare =
        (options.usageCounts?.[recommendationDishKey(left.dish)] || 0) -
        (options.usageCounts?.[recommendationDishKey(right.dish)] || 0);
      if (usageCompare !== 0) {
        return usageCompare;
      }

      const preferredCompare = Number(preferredIds.has(right.dish.id)) - Number(preferredIds.has(left.dish.id));
      if (preferredCompare !== 0) {
        return preferredCompare;
      }

      const orderCompare = (options.order?.[left.dish.id] || 0) - (options.order?.[right.dish.id] || 0);
      if (orderCompare !== 0) {
        return orderCompare;
      }

      return recommendationDishKey(left.dish).localeCompare(recommendationDishKey(right.dish));
    });
};

export const dishPassesProfileSafety = (
  dish: Dish,
  profile: UserProfile,
  strictMedical: boolean = profile.strictMedical ?? false,
) => {
  if ((dish.allergens || []).some((allergen) => profile.allergens.includes(allergen))) {
    return false;
  }
  if (!matchesDietaryPreference(dish, profile.dietaryPreference)) {
    return false;
  }
  if (strictMedical && !passesStrictMedical(dish, profile.conditions || [])) {
    return false;
  }
  return true;
};

const dedupeRecommendationCandidates = (candidates: RecommendationCandidate[]) => {
  const seen = new Map<string, RecommendationCandidate>();

  candidates.forEach((candidate) => {
    const key = recommendationDishKey(candidate.dish);
    if (!key) {
      return;
    }
    const existing = seen.get(key);
    if (!existing) {
      seen.set(key, candidate);
      return;
    }

    if (shouldReplaceCandidate(existing, candidate)) {
      seen.set(key, candidate);
    }
  });

  return Array.from(seen.values());
};

const shouldReplaceCandidate = (
  current: RecommendationCandidate,
  incoming: RecommendationCandidate,
) => {
  const currentPriority = sourcePriority[current.source || 'unknown'];
  const incomingPriority = sourcePriority[incoming.source || 'unknown'];
  if (incomingPriority !== currentPriority) {
    return incomingPriority < currentPriority;
  }

  const incomingSignal = incoming.retrievalScore ?? incoming.score ?? incoming.dish.matchScore ?? 0;
  const currentSignal = current.retrievalScore ?? current.score ?? current.dish.matchScore ?? 0;
  return incomingSignal > currentSignal;
};

const preferredMealTypesForProfile = (profile: UserProfile) => {
  if ((profile.mealsPerDay || 2) <= 2) {
    return new Set<Dish['type']>(['Lunch', 'Dinner']);
  }
  return new Set<Dish['type']>(['Breakfast', 'Lunch', 'Dinner']);
};

const scoreTokenMap = (
  tokens: string[],
  map: Record<string, number> | undefined,
  unit: number,
) => {
  if (!map || tokens.length === 0) {
    return 0;
  }

  const rawScore = tokens.reduce((sum, token) => sum + (map[token] || 0) * unit, 0);
  if (rawScore > 0) {
    return Math.min(rawScore, ranking.signalBoostCap);
  }
  return Math.max(rawScore, -ranking.signalBoostCap);
};

const scoreRecommendationCandidate = (
  candidate: RecommendationCandidate,
  profile: UserProfile,
  options: RecommendationRankOptions,
  preferredIds: Set<string>,
) => {
  let score = 100;
  const dish = candidate.dish;
  const key = recommendationDishKey(dish);
  const combinedSignals = combinedTags(dish);
  const tokenSignals = buildRecommendationSignalTokens(dish);
  const cuisines = (profile.cuisines || []).map(normalizeRecommendationValue).filter(Boolean);
  const recentIds = new Set((options.recentIds || []).map(normalizeRecommendationValue));
  const recentCuisines = new Set((options.recentCuisines || []).map(normalizeRecommendationValue));
  const pantryStock = (options.pantryStock || []).map(normalizeRecommendationValue).filter(Boolean);
  const mustHaveIngredients = (options.mustHaveIngredients || []).map(normalizeRecommendationValue).filter(Boolean);
  const preferredMealTypes = preferredMealTypesForProfile(profile);
  const dietaryPreference = normalizeRecommendationValue(profile.dietaryPreference || 'Any');
  const spicePreference = normalizeRecommendationValue(profile.spicePreference || 'Any');
  const matchesDiet = matchesDietaryPreference(dish, profile.dietaryPreference);
  const usageCounts = options.usageCounts || {};
  const signalMemory = profile.recommendationSignals;
  const dishCalories = dish.macros?.calories || 0;
  const dishProtein = dish.macros?.protein || 0;
  const weeklyDishUsage = options.weeklyDishUsage || {};
  const weeklyPrimaryIngredientUsage = options.weeklyPrimaryIngredientUsage || {};
  const reasonEntries: Array<{ tag: string; weight: number }> = [];

  const addReason = (tag: string, weight: number) => {
    if (weight > 0) {
      reasonEntries.push({ tag, weight });
    }
  };

  if (options.mealType && dish.type === options.mealType) {
    score += ranking.mealTypeExact;
    addReason('meal_type_fit', ranking.mealTypeExact);
  } else if (preferredMealTypes.has(dish.type)) {
    score += ranking.preferredMealType;
    addReason('meal_type_fit', ranking.preferredMealType);
  } else if ((profile.mealsPerDay || 2) <= 2 && dish.type === 'Breakfast') {
    score += ranking.breakfastPenaltyTwoMeals;
  } else if (dish.type === 'Snack') {
    score += ranking.snackPenalty;
  }

  score += (usageCounts[key] || 0) * ranking.usagePenalty;
  if (recentIds.has(key) || recentIds.has(normalizeRecommendationValue(dish.id))) {
    score += ranking.recentPenalty;
  }

  if (preferredIds.has(dish.id)) {
    score += ranking.preferredIdBoost;
    addReason('preferred_dish', ranking.preferredIdBoost);
  }
  if (dish.isStaple) {
    score += ranking.stapleBoost;
  }

  if (cuisines.some((cuisine) => matchesCuisine(cuisine, normalizeRecommendationValue(dish.cuisine)))) {
    score += ranking.cuisineBoost;
    addReason('cuisine_match', ranking.cuisineBoost);
  }

  if (recentCuisines.has(normalizeRecommendationValue(dish.cuisine || ''))) {
    score += ranking.cuisineFatiguePenalty;
  }

  if (dietaryPreference !== 'any') {
    score += matchesDiet ? ranking.dietMatchBoost : ranking.dietMismatchPenalty;
    if (matchesDiet) {
      addReason('diet_fit', ranking.dietMatchBoost);
    }
  }

  score += scoreTokenMap(tokenSignals.cuisines, signalMemory?.positiveCuisines, ranking.positiveCuisineUnit);
  score += scoreTokenMap(tokenSignals.cuisines, signalMemory?.negativeCuisines, ranking.negativeCuisineUnit);
  score += scoreTokenMap(tokenSignals.ingredients, signalMemory?.positiveIngredients, ranking.positiveIngredientUnit);
  score += scoreTokenMap(tokenSignals.ingredients, signalMemory?.negativeIngredients, ranking.negativeIngredientUnit);
  score += scoreTokenMap(tokenSignals.tags, signalMemory?.positiveTags, ranking.positiveTagUnit);
  score += scoreTokenMap(tokenSignals.tags, signalMemory?.negativeTags, ranking.negativeTagUnit);
  score += scoreTokenMap(tokenSignals.mealTypes, signalMemory?.positiveMealTypes as Record<string, number> | undefined, ranking.positiveMealTypeUnit);
  score += scoreTokenMap(tokenSignals.mealTypes, signalMemory?.negativeMealTypes as Record<string, number> | undefined, ranking.negativeMealTypeUnit);

  if (matchesPreferenceSignal(dish, profile.likedDishes || [])) {
    score += ranking.likedFallbackBoost;
    addReason('liked_history', ranking.likedFallbackBoost);
  }
  if (matchesPreferenceSignal(dish, profile.dislikedDishes || [])) {
    score += ranking.dislikedFallbackPenalty;
  }

  const pantryCoverage = pantryStock.length > 0 ? getPantryCoverage(dish, pantryStock) : 0;
  if (pantryCoverage > 0) {
    const pantryBoost =
      Math.round(pantryCoverage * ranking.pantryCoverageUnit) +
      (options.prioritizePantry ? ranking.pantryStrongBoost : ranking.pantryLightBoost);
    score += pantryBoost;
    addReason('uses_pantry', pantryBoost);
  }

  const mustHaveMatches = countMustHaveMatches(dish, mustHaveIngredients);
  if (mustHaveMatches > 0) {
    const mustHaveBoost = ranking.mustHaveIngredientBoost * mustHaveMatches;
    score += mustHaveBoost;
    addReason('must_have_ingredient', mustHaveBoost);
  }

  const weeklyDishPenalty = (weeklyDishUsage[key] || 0) * ranking.weeklyDuplicateDishPenalty;
  score += weeklyDishPenalty;
  const normalizedPrimaryIngredient = normalizeRecommendationValue(dish.primaryIngredient || '');
  const primaryIngredientPenalty = normalizedPrimaryIngredient
    ? (weeklyPrimaryIngredientUsage[normalizedPrimaryIngredient] || 0) * ranking.weeklyDuplicatePrimaryIngredientPenalty
    : 0;
  score += primaryIngredientPenalty;
  if (!weeklyDishUsage[key] && !primaryIngredientPenalty) {
    score += ranking.varietyBoost;
    addReason('variety_boost', ranking.varietyBoost);
  }

  if (options.remainingCalories !== undefined) {
    if (options.remainingCalories <= 0) {
      if (dishCalories >= 320) {
        score += ranking.remainingCaloriesZeroHighPenalty;
      } else if (dishCalories <= 220) {
        score += ranking.remainingCaloriesZeroLowBoost;
      }
    } else if (dishCalories > options.remainingCalories * 1.2) {
      score += ranking.remainingCaloriesHighPenalty;
    } else if (dishCalories > options.remainingCalories) {
      score += ranking.remainingCaloriesSoftPenalty;
    } else if (dishCalories >= options.remainingCalories * 0.5) {
      score += ranking.remainingCaloriesTargetBoost;
      addReason('calorie_fit', ranking.remainingCaloriesTargetBoost);
    } else if (dishCalories <= options.remainingCalories * 0.3) {
      score += ranking.remainingCaloriesLowPenalty;
    }
  }

  if (options.remainingProtein !== undefined && options.remainingProtein > 10) {
    if (dishProtein >= 20) {
      score += ranking.remainingProteinHighBoost;
      addReason('high_protein', ranking.remainingProteinHighBoost);
    } else if (dishProtein >= 10) {
      score += ranking.remainingProteinMediumBoost;
      addReason('high_protein', ranking.remainingProteinMediumBoost);
    } else {
      score += ranking.remainingProteinLowPenalty;
    }
  }
  if (options.remainingProtein !== undefined && options.remainingProtein <= 0) {
    if (dishProtein >= 20) {
      score += ranking.proteinOverTargetHighPenalty;
    } else if (dishProtein >= 10) {
      score += ranking.proteinOverTargetMediumPenalty;
    }
  }
  if (options.proteinOverage && dishProtein >= 20) {
    score += ranking.proteinOveragePenalty;
  }

  if (spicePreference === 'hot') {
    score += isSpicy(combinedSignals) ? ranking.spicyHotBoost : ranking.spicyHotPenalty;
  } else if (spicePreference === 'medium') {
    score += isSpicy(combinedSignals) ? ranking.spicyMediumBoost : 0;
  } else if (spicePreference === 'mild' || spicePreference === 'low') {
    score += isSpicy(combinedSignals)
      ? ranking.spicyMildPenalty
      : isGentle(combinedSignals)
        ? ranking.gentleMildBoost
        : ranking.neutralMildBoost;
  }

  if (options.strictMedical && !passesStrictMedical(dish, profile.conditions || [])) {
    score += ranking.strictMedicalPenalty;
  }
  const medicalDelta = medicalScore(dish, profile, options.strictMedical || false, combinedSignals);
  score += medicalDelta;
  if (medicalDelta > 0) {
    if (hasLowGiSignal(combinedSignals) || dish.glycemicIndex === 'Low') {
      addReason('low_gi', medicalDelta);
    }
    if (hasHeartFriendlySignal(combinedSignals)) {
      addReason('heart_friendly', medicalDelta);
    }
    if (hasHighProteinSignal(combinedSignals) || (dish.macros?.protein || 0) >= 18) {
      addReason('high_protein', medicalDelta);
    }
    if (hasSatietySignal(combinedSignals)) {
      addReason('satiety_fit', medicalDelta);
    }
  }

  if (prefersReducedSweetBreakfasts(profile) && dish.type === 'Breakfast' && hasSweetSignal(combinedSignals)) {
    score += ranking.sweetBreakfastPenalty;
  }

  if (dish.matchScore) {
    score += Math.round(dish.matchScore / ranking.matchScoreDivisor);
  }

  if (candidate.source === 'approved' || candidate.source === 'cached') {
    addReason('trusted_local', 1);
  }

  const reasonTags = Array.from(
    new Map(
      reasonEntries
        .sort((left, right) => right.weight - left.weight)
        .map((entry) => [entry.tag, entry]),
    ).values(),
  )
    .map((entry) => entry.tag)
    .slice(0, 5);

  return {
    score,
    reasonTags,
  };
};

const medicalScore = (
  dish: Dish,
  profile: UserProfile,
  strictMedical: boolean,
  combinedSignals: string[],
) => {
  const conditions = profile.conditions || [];
  if (conditions.length === 0) {
    return 0;
  }

  let score = 0;
  const lowGi = hasLowGiSignal(combinedSignals);
  const heartFriendly = hasHeartFriendlySignal(combinedSignals);
  const salty = hasSaltySignal(combinedSignals);
  const highProtein = hasHighProteinSignal(combinedSignals);
  const sweet = hasSweetSignal(combinedSignals);
  const satiating = hasSatietySignal(combinedSignals);
  const tighterGlycemicControl = prefersTighterGlycemicControl(profile);
  const highProteinPreference = prefersHigherProtein(profile);
  const highSatietyPreference = prefersHigherSatiety(profile);
  const lowSodiumPreference = prefersLowSodium(profile);
  const reduceSweetBreakfasts = prefersReducedSweetBreakfasts(profile);

  if (conditions.includes(HealthCondition.Diabetes) || conditions.includes(HealthCondition.PCOS)) {
    if (dish.glycemicIndex === 'Low' || lowGi) {
      score += ranking.healthLowGiBoost;
      if (tighterGlycemicControl) {
        score += ranking.diabetesTighterControlBoost;
      }
    } else if (
      (strictMedical && (dish.macros?.carbs || 0) >= 45) ||
      (tighterGlycemicControl && (dish.macros?.carbs || 0) >= 35)
    ) {
      score += ranking.healthHighCarbPenalty;
      if (tighterGlycemicControl) {
        score += ranking.diabetesTighterControlCarbPenalty;
      }
    }
  }

  if (conditions.includes(HealthCondition.Hypertension)) {
    if (heartFriendly) {
      score += ranking.heartFriendlyBoost;
      if (lowSodiumPreference) {
        score += ranking.sodiumSensitivityBoost;
      }
    } else if ((strictMedical && salty) || (lowSodiumPreference && salty)) {
      score += ranking.saltyPenalty;
      if (lowSodiumPreference) {
        score += ranking.sodiumSensitivityPenalty;
      }
    }
  }

  if (conditions.includes(HealthCondition.PCOS) && (highProtein || (dish.macros?.protein || 0) >= 18)) {
    score += ranking.pcosProteinBoost;
  }

  if (highProteinPreference && (highProtein || (dish.macros?.protein || 0) >= 18)) {
    score += ranking.proteinPriorityBoost;
  }

  if (highSatietyPreference && (satiating || (dish.macros?.protein || 0) >= 14)) {
    score += ranking.satietyPriorityBoost;
  }

  if (reduceSweetBreakfasts && dish.type === 'Breakfast' && sweet) {
    score += ranking.sweetBreakfastPenalty;
  }

  return score;
};

const combinedTags = (dish: Dish) =>
  [
    dish.name,
    dish.localName,
    dish.description,
    dish.cuisine,
    dish.primaryIngredient || '',
    ...(dish.tags || []),
    ...(dish.healthTags || []),
    ...(dish.ingredients || []).map((ingredient) => ingredient.name),
    dish.flavorProfile || '',
    dish.textureProfile || '',
    dish.glycemicIndex || '',
  ]
    .map(normalizeRecommendationValue)
    .filter(Boolean);

const matchesDietaryPreference = (dish: Dish, dietaryPreference: UserProfile['dietaryPreference']) => {
  const normalized = normalizeRecommendationValue(dietaryPreference || 'Any');
  if (!normalized || normalized === 'any') {
    return true;
  }

  const signals = combinedTags(dish);
  const nonVeg = isNonVegetarianDish(signals);
  const hasEgg = containsEggSignal(signals);
  const hasDairy = dish.allergens?.includes(Allergen.Dairy) || signals.some((tag) => tag.includes('paneer') || tag.includes('yogurt'));
  const lowCarb = signals.some((tag) => tag.includes('low-carb') || tag.includes('low carb') || tag.includes('keto'));
  const highProtein = signals.some((tag) => tag.includes('high protein'));
  const glutenFree = signals.some((tag) => tag.includes('gluten-free') || tag.includes('gluten free'));

  if (normalized === 'vegan') {
    return !nonVeg && !hasEgg && !hasDairy;
  }
  if (normalized === 'vegetarian') {
    return !nonVeg && !hasEgg;
  }
  if (isNonVegetarianPreference(normalized)) {
    return nonVeg;
  }
  if (normalized === 'high protein') {
    return highProtein || (dish.macros?.protein || 0) >= 18;
  }
  if (normalized === 'keto') {
    return lowCarb && (dish.macros?.carbs || 0) <= 18;
  }
  if (normalized === 'gluten-free' || normalized === 'gluten free') {
    return glutenFree || !(dish.allergens || []).includes(Allergen.Gluten);
  }
  if (normalized === 'paleo') {
    return !hasDairy && !(dish.allergens || []).includes(Allergen.Gluten) && (dish.macros?.carbs || 0) <= 25;
  }

  return true;
};

const matchesPreferenceSignal = (dish: Dish, preferences: string[]) => {
  const signals = [
    dish.name,
    dish.localName,
    dish.primaryIngredient || '',
    ...(dish.ingredients || []).map((ingredient) => ingredient.name),
    ...(dish.tags || []),
  ].map(normalizeRecommendationValue).filter(Boolean);

  return preferences.some((preference) => {
    const normalized = normalizeRecommendationValue(preference);
    return normalized.length >= 3 && signals.some((signal) => signal.includes(normalized) || normalized.includes(signal));
  });
};

const passesStrictMedical = (dish: Dish, conditions: HealthCondition[]) => {
  if (conditions.length === 0) {
    return true;
  }

  const signals = combinedTags(dish);
  if ((conditions.includes(HealthCondition.Diabetes) || conditions.includes(HealthCondition.PCOS)) &&
      dish.glycemicIndex === 'High' &&
      !hasLowGiSignal(signals)) {
    return false;
  }
  if ((conditions.includes(HealthCondition.Diabetes) || conditions.includes(HealthCondition.PCOS)) &&
      !hasLowGiSignal(signals) &&
      (dish.macros?.carbs || 0) >= 45) {
    return false;
  }
  if (conditions.includes(HealthCondition.Hypertension) &&
      hasSaltySignal(signals) &&
      !hasHeartFriendlySignal(signals)) {
    return false;
  }

  return true;
};

const getPantryCoverage = (dish: Dish, pantryStock: string[]) => {
  if (pantryStock.length === 0) {
    return 0;
  }

  const ingredients = [
    dish.primaryIngredient || '',
    ...(dish.ingredients || []).map((ingredient) => ingredient.name),
    dish.name,
    dish.localName,
  ].map(normalizeRecommendationValue).filter(Boolean);

  if (ingredients.length === 0) {
    return 0;
  }

  const matched = ingredients.filter((ingredient) =>
    pantryStock.some((item) => ingredient.includes(item) || item.includes(ingredient)),
  );

  return matched.length / ingredients.length;
};

const countMustHaveMatches = (dish: Dish, mustHaveIngredients: string[]) => {
  if (mustHaveIngredients.length === 0) {
    return 0;
  }

  const haystack = [
    dish.name,
    dish.localName,
    dish.description,
    dish.primaryIngredient || '',
    ...(dish.tags || []),
    ...(dish.ingredients || []).map((ingredient) => ingredient.name),
  ].map(normalizeRecommendationValue).join(' ');

  return mustHaveIngredients.filter((ingredient) => haystack.includes(ingredient)).length;
};

const hasLowGiSignal = (signals: string[]) =>
  signals.some((tag) => tag.includes('low gi') || tag.includes('diabetic') || tag.includes('low-carb') || tag.includes('low carb') || tag.includes('fiber rich'));

const hasHeartFriendlySignal = (signals: string[]) =>
  signals.some((tag) => tag.includes('heart') || tag.includes('low sodium') || tag.includes('low-sodium'));

const hasHighProteinSignal = (signals: string[]) =>
  signals.some((tag) => tag.includes('high protein'));

const hasSweetSignal = (signals: string[]) =>
  signals.some((tag) =>
    tag.includes('sweet') ||
    tag.includes('sugar') ||
    tag.includes('dessert') ||
    tag.includes('jaggery') ||
    tag.includes('honey'),
  );

const hasSatietySignal = (signals: string[]) =>
  signals.some((tag) =>
    tag.includes('filling') ||
    tag.includes('satiety') ||
    tag.includes('fiber rich') ||
    tag.includes('whole grain') ||
    tag.includes('comfort'),
  );

const hasSaltySignal = (signals: string[]) =>
  signals.some((tag) => tag.includes('salty') || tag.includes('pickle') || tag.includes('achar'));

const isSpicy = (signals: string[]) =>
  signals.some((tag) => tag.includes('spicy') || tag.includes('hot') || tag.includes('masala') || tag.includes('chilli') || tag.includes('pepper'));

const isGentle = (signals: string[]) =>
  signals.some((tag) => tag.includes('gentle') || tag.includes('light') || tag.includes('comfort') || tag.includes('easy to digest') || tag.includes('easy-to-digest'));

const isNonVegetarianDish = (signals: string[]) => {
  const words = ['non-veg', 'non veg', 'nonvegetarian', 'non-vegetarian', 'chicken', 'fish', 'prawn', 'mutton', 'lamb', 'beef', 'pork', 'egg', 'anda'];
  return signals.some((tag) => !containsEggSafeWord(tag) && words.some((word) => tag.includes(word)));
};

const containsEggSignal = (signals: string[]) =>
  signals.some((tag) => !containsEggSafeWord(tag) && (tag.includes('egg') || tag.includes('anda')));

const containsEggSafeWord = (value: string) =>
  value.includes('eggplant') || value.includes('baingan') || value.includes('brinjal');

const isNonVegetarianPreference = (value: string) =>
  value === 'non-vegetarian' || value === 'non vegetarian' || value === 'nonveg';

const matchesCuisine = (preferred: string, actual: string) =>
  preferred === actual || preferred.includes(actual) || actual.includes(preferred);
