import { Dish, DishTypeName, RecommendationSignals, UserProfile } from '../types';
import { recommendationConfig } from './recommendationConfig';

export type RecommendationOutcome =
  | 'shown'
  | 'liked'
  | 'disliked'
  | 'planned'
  | 'cooked'
  | 'removed_from_plan';

const signalCaps = recommendationConfig.caps;
const feedbackWeights = recommendationConfig.feedback;

const positiveOutcomes = new Set<RecommendationOutcome>(['shown', 'liked', 'planned', 'cooked']);
const strongPositiveOutcomes = new Set<RecommendationOutcome>(['liked', 'cooked']);

export const normalizeRecommendationValue = (value: string) =>
  value.trim().toLowerCase();

export const recommendationDishKey = (dish: Pick<Dish, 'name' | 'localName'>) => {
  const localName = normalizeRecommendationValue(dish.localName || '');
  return localName || normalizeRecommendationValue(dish.name || '');
};

const trimSignalMap = (
  source: Record<string, number> | undefined,
  maxEntries: number,
) => {
  if (!source) {
    return undefined;
  }

  const sortedEntries = Object.entries(source)
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .sort((left, right) => right[1] - left[1])
    .slice(0, maxEntries);

  if (sortedEntries.length === 0) {
    return undefined;
  }

  return Object.fromEntries(sortedEntries);
};

const updateSignalMap = (
  source: Record<string, number> | undefined,
  tokens: string[],
  delta: number,
  maxEntries: number,
) => {
  if (tokens.length === 0 || delta <= 0) {
    return trimSignalMap(source, maxEntries);
  }

  const next = { ...(source || {}) };
  tokens.forEach((token) => {
    if (!token) {
      return;
    }
    next[token] = Number(((next[token] || 0) + delta).toFixed(3));
  });

  return trimSignalMap(next, maxEntries);
};

const capList = (items: string[], maxItems: number) =>
  Array.from(new Set(items.filter(Boolean))).slice(-maxItems);

const removeValue = (items: string[] | undefined, value: string) => {
  const normalized = normalizeRecommendationValue(value);
  return (items || []).filter(
    (item) => normalizeRecommendationValue(item) !== normalized,
  );
};

const topEntries = (
  source: Record<string, number> | undefined,
  count: number,
) => {
  if (!source) {
    return [] as string[];
  }

  return Object.entries(source)
    .sort((left, right) => right[1] - left[1])
    .slice(0, count)
    .map(([key]) => key);
};

const dedupeTokens = (values: Array<string | undefined>) =>
  Array.from(
    new Set(
      values
        .map((value) => normalizeRecommendationValue(value || ''))
        .filter((value) => value.length >= 2),
    ),
  );

export interface RecommendationSignalTokens {
  cuisines: string[];
  ingredients: string[];
  tags: string[];
  mealTypes: DishTypeName[];
}

export const buildRecommendationSignalTokens = (
  dish: Pick<
    Dish,
    | 'name'
    | 'localName'
    | 'description'
    | 'cuisine'
    | 'primaryIngredient'
    | 'ingredients'
    | 'tags'
    | 'healthTags'
    | 'type'
    | 'flavorProfile'
    | 'textureProfile'
    | 'glycemicIndex'
  >,
): RecommendationSignalTokens => ({
  cuisines: dedupeTokens([dish.cuisine]),
  ingredients: dedupeTokens([
    dish.primaryIngredient,
    ...((dish.ingredients || []).map((ingredient) => ingredient.name) || []),
  ]),
  tags: dedupeTokens([
    ...(dish.tags || []),
    ...(dish.healthTags || []),
    dish.flavorProfile,
    dish.textureProfile,
    dish.glycemicIndex,
  ]),
  mealTypes: [dish.type],
});

const mergeSignalMaps = (
  left: Record<string, number> | undefined,
  right: Record<string, number> | undefined,
  maxEntries: number,
) => {
  const next: Record<string, number> = { ...(left || {}) };
  Object.entries(right || {}).forEach(([key, value]) => {
    next[key] = Number(((next[key] || 0) + value).toFixed(3));
  });
  return trimSignalMap(next, maxEntries);
};

export const mergeRecommendationSignals = (
  left?: RecommendationSignals,
  right?: RecommendationSignals,
): RecommendationSignals | undefined => {
  if (!left && !right) {
    return undefined;
  }

  return {
    positiveCuisines: mergeSignalMaps(
      left?.positiveCuisines,
      right?.positiveCuisines,
      signalCaps.cuisineSignals,
    ),
    negativeCuisines: mergeSignalMaps(
      left?.negativeCuisines,
      right?.negativeCuisines,
      signalCaps.cuisineSignals,
    ),
    positiveIngredients: mergeSignalMaps(
      left?.positiveIngredients,
      right?.positiveIngredients,
      signalCaps.ingredientSignals,
    ),
    negativeIngredients: mergeSignalMaps(
      left?.negativeIngredients,
      right?.negativeIngredients,
      signalCaps.ingredientSignals,
    ),
    positiveTags: mergeSignalMaps(
      left?.positiveTags,
      right?.positiveTags,
      signalCaps.tagSignals,
    ),
    negativeTags: mergeSignalMaps(
      left?.negativeTags,
      right?.negativeTags,
      signalCaps.tagSignals,
    ),
    positiveMealTypes: mergeSignalMaps(
      left?.positiveMealTypes,
      right?.positiveMealTypes,
      signalCaps.mealTypeSignals,
    ) as RecommendationSignals['positiveMealTypes'],
    negativeMealTypes: mergeSignalMaps(
      left?.negativeMealTypes,
      right?.negativeMealTypes,
      signalCaps.mealTypeSignals,
    ) as RecommendationSignals['negativeMealTypes'],
    recentDishKeys: capList(
      [
        ...(left?.recentDishKeys || []),
        ...(right?.recentDishKeys || []),
      ].map(normalizeRecommendationValue),
      signalCaps.recentDishKeys,
    ),
    lastUpdated: Math.max(left?.lastUpdated || 0, right?.lastUpdated || 0),
  };
};

export const applyRecommendationOutcomeToProfile = (
  profile: UserProfile,
  dish: Dish,
  outcome: RecommendationOutcome,
): UserProfile => {
  const tokens = buildRecommendationSignalTokens(dish);
  const currentSignals = profile.recommendationSignals || {};
  const rawDelta = feedbackWeights[outcome] || 0;
  const delta = Math.abs(rawDelta);
  const positive = positiveOutcomes.has(outcome);
  const recentDishKey = recommendationDishKey(dish);

  const nextSignals: RecommendationSignals = {
    positiveCuisines: positive
      ? updateSignalMap(
          currentSignals.positiveCuisines,
          tokens.cuisines,
          delta,
          signalCaps.cuisineSignals,
        )
      : trimSignalMap(currentSignals.positiveCuisines, signalCaps.cuisineSignals),
    negativeCuisines: positive
      ? trimSignalMap(currentSignals.negativeCuisines, signalCaps.cuisineSignals)
      : updateSignalMap(
          currentSignals.negativeCuisines,
          tokens.cuisines,
          delta,
          signalCaps.cuisineSignals,
        ),
    positiveIngredients: positive
      ? updateSignalMap(
          currentSignals.positiveIngredients,
          tokens.ingredients,
          delta,
          signalCaps.ingredientSignals,
        )
      : trimSignalMap(currentSignals.positiveIngredients, signalCaps.ingredientSignals),
    negativeIngredients: positive
      ? trimSignalMap(currentSignals.negativeIngredients, signalCaps.ingredientSignals)
      : updateSignalMap(
          currentSignals.negativeIngredients,
          tokens.ingredients,
          delta,
          signalCaps.ingredientSignals,
        ),
    positiveTags: positive
      ? updateSignalMap(
          currentSignals.positiveTags,
          tokens.tags,
          delta,
          signalCaps.tagSignals,
        )
      : trimSignalMap(currentSignals.positiveTags, signalCaps.tagSignals),
    negativeTags: positive
      ? trimSignalMap(currentSignals.negativeTags, signalCaps.tagSignals)
      : updateSignalMap(
          currentSignals.negativeTags,
          tokens.tags,
          delta,
          signalCaps.tagSignals,
        ),
    positiveMealTypes: positive
      ? (updateSignalMap(
          currentSignals.positiveMealTypes as Record<string, number> | undefined,
          tokens.mealTypes,
          delta,
          signalCaps.mealTypeSignals,
        ) as RecommendationSignals['positiveMealTypes'])
      : (trimSignalMap(
          currentSignals.positiveMealTypes as Record<string, number> | undefined,
          signalCaps.mealTypeSignals,
        ) as RecommendationSignals['positiveMealTypes']),
    negativeMealTypes: positive
      ? (trimSignalMap(
          currentSignals.negativeMealTypes as Record<string, number> | undefined,
          signalCaps.mealTypeSignals,
        ) as RecommendationSignals['negativeMealTypes'])
      : (updateSignalMap(
          currentSignals.negativeMealTypes as Record<string, number> | undefined,
          tokens.mealTypes,
          delta,
          signalCaps.mealTypeSignals,
        ) as RecommendationSignals['negativeMealTypes']),
    recentDishKeys: recentDishKey
      ? capList(
          [...(currentSignals.recentDishKeys || []), recentDishKey].map(
            normalizeRecommendationValue,
          ),
          signalCaps.recentDishKeys,
        )
      : currentSignals.recentDishKeys,
    lastUpdated: Date.now(),
  };

  let likedDishes = profile.likedDishes || [];
  let dislikedDishes = profile.dislikedDishes || [];

  if (strongPositiveOutcomes.has(outcome)) {
    dislikedDishes = removeValue(dislikedDishes, dish.name);
    likedDishes = capList(
      [...removeValue(likedDishes, dish.name), dish.name],
      signalCaps.likedDishNames,
    );
  } else if (outcome === 'disliked') {
    likedDishes = removeValue(likedDishes, dish.name);
    dislikedDishes = capList(
      [...removeValue(dislikedDishes, dish.name), dish.name],
      signalCaps.dislikedDishNames,
    );
  }

  return {
    ...profile,
    likedDishes,
    dislikedDishes,
    recommendationSignals: nextSignals,
  };
};

export const summarizeRecommendationSignals = (
  signals?: RecommendationSignals,
) => {
  if (!signals) {
    return '';
  }

  const likedCuisines = topEntries(signals.positiveCuisines, 2);
  const likedIngredients = topEntries(signals.positiveIngredients, 3);
  const likedTags = topEntries(signals.positiveTags, 3);
  const avoidedCuisines = topEntries(signals.negativeCuisines, 2);
  const avoidedIngredients = topEntries(signals.negativeIngredients, 3);

  const parts = [
    likedCuisines.length > 0
      ? `Taste signals: prioritise ${likedCuisines.join(', ')} cuisine.`
      : '',
    likedIngredients.length > 0
      ? `Frequently liked ingredients: ${likedIngredients.join(', ')}.`
      : '',
    likedTags.length > 0
      ? `Preferred qualities: ${likedTags.join(', ')}.`
      : '',
    avoidedCuisines.length > 0
      ? `Downrank cuisines the user often rejects: ${avoidedCuisines.join(', ')}.`
      : '',
    avoidedIngredients.length > 0
      ? `Avoid ingredients often rejected: ${avoidedIngredients.join(', ')}.`
      : '',
  ].filter(Boolean);

  return parts.join(' ');
};
