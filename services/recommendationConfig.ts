import rawRecommendationProfile from '../tadkasync/assets/recommendation/recommendation_profile.json';

export interface RecommendationRankingConfig {
  mealTypeExact: number;
  preferredMealType: number;
  breakfastPenaltyTwoMeals: number;
  snackPenalty: number;
  usagePenalty: number;
  recentPenalty: number;
  preferredIdBoost: number;
  stapleBoost: number;
  cuisineBoost: number;
  dietMatchBoost: number;
  dietMismatchPenalty: number;
  likedFallbackBoost: number;
  dislikedFallbackPenalty: number;
  positiveCuisineUnit: number;
  negativeCuisineUnit: number;
  positiveIngredientUnit: number;
  negativeIngredientUnit: number;
  positiveTagUnit: number;
  negativeTagUnit: number;
  positiveMealTypeUnit: number;
  negativeMealTypeUnit: number;
  pantryStrongBoost: number;
  pantryLightBoost: number;
  pantryCoverageUnit: number;
  mustHaveIngredientBoost: number;
  cuisineFatiguePenalty: number;
  weeklyDuplicateDishPenalty: number;
  weeklyDuplicatePrimaryIngredientPenalty: number;
  varietyBoost: number;
  remainingCaloriesZeroHighPenalty: number;
  remainingCaloriesZeroLowBoost: number;
  remainingCaloriesHighPenalty: number;
  remainingCaloriesSoftPenalty: number;
  remainingCaloriesTargetBoost: number;
  remainingCaloriesLowPenalty: number;
  remainingProteinHighBoost: number;
  remainingProteinMediumBoost: number;
  remainingProteinLowPenalty: number;
  proteinOverTargetHighPenalty: number;
  proteinOverTargetMediumPenalty: number;
  proteinOveragePenalty: number;
  spicyHotBoost: number;
  spicyHotPenalty: number;
  spicyMediumBoost: number;
  spicyMildPenalty: number;
  gentleMildBoost: number;
  neutralMildBoost: number;
  strictMedicalPenalty: number;
  healthLowGiBoost: number;
  healthHighCarbPenalty: number;
  heartFriendlyBoost: number;
  saltyPenalty: number;
  pcosProteinBoost: number;
  diabetesTighterControlBoost: number;
  diabetesTighterControlCarbPenalty: number;
  proteinPriorityBoost: number;
  satietyPriorityBoost: number;
  sweetBreakfastPenalty: number;
  sodiumSensitivityBoost: number;
  sodiumSensitivityPenalty: number;
  matchScoreDivisor: number;
  signalBoostCap: number;
}

export interface RecommendationFeedbackConfig {
  shown: number;
  liked: number;
  disliked: number;
  planned: number;
  cooked: number;
  removed_from_plan: number;
}

export interface RecommendationCapsConfig {
  recentDishKeys: number;
  likedDishNames: number;
  dislikedDishNames: number;
  cuisineSignals: number;
  ingredientSignals: number;
  tagSignals: number;
  mealTypeSignals: number;
}

export interface RecommendationRetrievalConfig {
  defaultNamespace: string;
  legacyNamespaces?: string[];
  minResults: number;
  minStrongResults: number;
  weakScoreThreshold: number;
  alphaBase: number;
  alphaMin: number;
  alphaUserDecay: number;
}

export interface SharedRecommendationConfig {
  version: number;
  ranking: RecommendationRankingConfig;
  feedback: RecommendationFeedbackConfig;
  caps: RecommendationCapsConfig;
  retrieval: RecommendationRetrievalConfig;
}

export const recommendationConfig =
  rawRecommendationProfile as SharedRecommendationConfig;
