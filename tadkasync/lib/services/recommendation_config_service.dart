import 'dart:convert';
import 'dart:developer' as dev;

import 'package:flutter/services.dart';

class SharedRecommendationConfig {
  final int version;
  final Map<String, double> ranking;
  final Map<String, double> feedback;
  final Map<String, int> caps;
  final Map<String, double> retrieval;

  const SharedRecommendationConfig({
    required this.version,
    required this.ranking,
    required this.feedback,
    required this.caps,
    required this.retrieval,
  });

  factory SharedRecommendationConfig.defaults() {
    return const SharedRecommendationConfig(
      version: 1,
      ranking: <String, double>{
        'mealTypeExact': 30,
        'preferredMealType': 14,
        'breakfastPenaltyTwoMeals': -24,
        'snackPenalty': -16,
        'usagePenalty': -14,
        'recentPenalty': -18,
        'preferredIdBoost': 14,
        'stapleBoost': 10,
        'cuisineBoost': 18,
        'dietMatchBoost': 12,
        'dietMismatchPenalty': -28,
        'likedFallbackBoost': 8,
        'dislikedFallbackPenalty': -10,
        'positiveCuisineUnit': 6,
        'negativeCuisineUnit': -6,
        'positiveIngredientUnit': 4,
        'negativeIngredientUnit': -4,
        'positiveTagUnit': 3,
        'negativeTagUnit': -3,
        'positiveMealTypeUnit': 2,
        'negativeMealTypeUnit': -2,
        'pantryStrongBoost': 16,
        'pantryLightBoost': 6,
        'pantryCoverageUnit': 10,
        'mustHaveIngredientBoost': 16,
        'cuisineFatiguePenalty': -10,
        'weeklyDuplicateDishPenalty': -20,
        'weeklyDuplicatePrimaryIngredientPenalty': -12,
        'varietyBoost': 6,
        'remainingCaloriesZeroHighPenalty': -24,
        'remainingCaloriesZeroLowBoost': 8,
        'remainingCaloriesHighPenalty': -28,
        'remainingCaloriesSoftPenalty': -12,
        'remainingCaloriesTargetBoost': 14,
        'remainingCaloriesLowPenalty': -4,
        'remainingProteinHighBoost': 18,
        'remainingProteinMediumBoost': 8,
        'remainingProteinLowPenalty': -5,
        'proteinOverTargetHighPenalty': -16,
        'proteinOverTargetMediumPenalty': -6,
        'proteinOveragePenalty': -10,
        'spicyHotBoost': 10,
        'spicyHotPenalty': -6,
        'spicyMediumBoost': 4,
        'spicyMildPenalty': -14,
        'gentleMildBoost': 10,
        'neutralMildBoost': 4,
        'strictMedicalPenalty': -24,
        'healthLowGiBoost': 18,
        'healthHighCarbPenalty': -18,
        'heartFriendlyBoost': 16,
        'saltyPenalty': -14,
        'pcosProteinBoost': 8,
        'diabetesTighterControlBoost': 8,
        'diabetesTighterControlCarbPenalty': -14,
        'proteinPriorityBoost': 10,
        'satietyPriorityBoost': 8,
        'sweetBreakfastPenalty': -12,
        'sodiumSensitivityBoost': 8,
        'sodiumSensitivityPenalty': -12,
        'matchScoreDivisor': 20,
        'signalBoostCap': 18,
      },
      feedback: <String, double>{
        'shown': 0.15,
        'liked': 1.0,
        'disliked': -1.0,
        'planned': 0.75,
        'cooked': 1.25,
        'removed_from_plan': -0.35,
      },
      caps: <String, int>{
        'recentDishKeys': 20,
        'likedDishNames': 30,
        'dislikedDishNames': 30,
        'cuisineSignals': 20,
        'ingredientSignals': 40,
        'tagSignals': 40,
        'mealTypeSignals': 8,
      },
      retrieval: <String, double>{
        'minResults': 5,
        'minStrongResults': 3,
        'weakScoreThreshold': 0.72,
        'alphaBase': 0.62,
        'alphaMin': 0.35,
        'alphaUserDecay': 0.02,
      },
    );
  }

  factory SharedRecommendationConfig.fromJson(Map<String, dynamic> json) {
    final fallback = SharedRecommendationConfig.defaults();
    return SharedRecommendationConfig(
      version: (json['version'] as num?)?.toInt() ?? fallback.version,
      ranking: _parseDoubleMap(json['ranking'], fallback.ranking),
      feedback: _parseDoubleMap(json['feedback'], fallback.feedback),
      caps: _parseIntMap(json['caps'], fallback.caps),
      retrieval: _parseDoubleMap(json['retrieval'], fallback.retrieval),
    );
  }

  static Map<String, double> _parseDoubleMap(
    dynamic source,
    Map<String, double> fallback,
  ) {
    final next = <String, double>{...fallback};
    if (source is Map) {
      source.forEach((key, value) {
        if (value is num) {
          next[key.toString()] = value.toDouble();
        }
      });
    }
    return Map<String, double>.unmodifiable(next);
  }

  static Map<String, int> _parseIntMap(
    dynamic source,
    Map<String, int> fallback,
  ) {
    final next = <String, int>{...fallback};
    if (source is Map) {
      source.forEach((key, value) {
        if (value is num) {
          next[key.toString()] = value.toInt();
        }
      });
    }
    return Map<String, int>.unmodifiable(next);
  }
}

class RecommendationConfigService {
  RecommendationConfigService._();

  static final RecommendationConfigService instance = RecommendationConfigService._();

  SharedRecommendationConfig _config = SharedRecommendationConfig.defaults();
  bool _loaded = false;

  SharedRecommendationConfig get config => _config;

  Future<void> ensureLoaded() async {
    if (_loaded) {
      return;
    }

    try {
      final raw = await rootBundle.loadString(
        'assets/recommendation/recommendation_profile.json',
      );
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        _config = SharedRecommendationConfig.fromJson(decoded);
      }
    } catch (error) {
      dev.log(
        'Recommendation config load failed: $error',
        name: 'RecommendationConfigService',
      );
    } finally {
      _loaded = true;
    }
  }
}
