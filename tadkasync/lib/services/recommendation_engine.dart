import '../models/models.dart';
import 'recommendation_config_service.dart';
import 'recommendation_feedback_service.dart';

enum RecommendationSource {
  approved,
  cached,
  pinecone,
  starter,
  generated,
  unknown,
}

String recommendationSourceLabel(RecommendationSource source) {
  switch (source) {
    case RecommendationSource.approved:
      return 'approved';
    case RecommendationSource.cached:
      return 'cached';
    case RecommendationSource.pinecone:
      return 'pinecone';
    case RecommendationSource.starter:
      return 'starter';
    case RecommendationSource.generated:
      return 'generated';
    case RecommendationSource.unknown:
      return 'unknown';
  }
}

RecommendationSource recommendationSourceFromLabel(String value) {
  switch (normalizeRecommendationValue(value)) {
    case 'approved':
      return RecommendationSource.approved;
    case 'cached':
    case 'cache':
      return RecommendationSource.cached;
    case 'pinecone':
      return RecommendationSource.pinecone;
    case 'starter':
      return RecommendationSource.starter;
    case 'generated':
      return RecommendationSource.generated;
    default:
      return RecommendationSource.unknown;
  }
}

class RecommendationCandidate {
  final Dish dish;
  final RecommendationSource source;
  final double? retrievalScore;
  final double? rerankScore;
  final String? namespace;
  final String? queryVariant;
  final List<String>? filterApplied;
  final List<String>? reasonTags;
  final int? preRerankRank;
  final int? postRerankRank;
  final double? score;

  const RecommendationCandidate({
    required this.dish,
    required this.source,
    this.retrievalScore,
    this.rerankScore,
    this.namespace,
    this.queryVariant,
    this.filterApplied,
    this.reasonTags,
    this.preRerankRank,
    this.postRerankRank,
    this.score,
  });

  RecommendationCandidate copyWith({
    Dish? dish,
    RecommendationSource? source,
    double? retrievalScore,
    double? rerankScore,
    String? namespace,
    String? queryVariant,
    List<String>? filterApplied,
    List<String>? reasonTags,
    int? preRerankRank,
    int? postRerankRank,
    double? score,
  }) {
    return RecommendationCandidate(
      dish: dish ?? this.dish,
      source: source ?? this.source,
      retrievalScore: retrievalScore ?? this.retrievalScore,
      rerankScore: rerankScore ?? this.rerankScore,
      namespace: namespace ?? this.namespace,
      queryVariant: queryVariant ?? this.queryVariant,
      filterApplied: filterApplied ?? this.filterApplied,
      reasonTags: reasonTags ?? this.reasonTags,
      preRerankRank: preRerankRank ?? this.preRerankRank,
      postRerankRank: postRerankRank ?? this.postRerankRank,
      score: score ?? this.score,
    );
  }
}

class RecommendationEngine {
  static bool dishPassesProfileSafety(
    Dish dish,
    UserProfile profile, {
    bool? strictMedical,
  }) {
    final hasBlockedAllergen = dish.allergens.any(profile.allergens.contains);
    if (hasBlockedAllergen) {
      return false;
    }
    if (!_matchesDietaryPreference(dish, profile.dietaryPreference)) {
      return false;
    }
    if ((strictMedical ?? profile.strictMedical ?? false) &&
        !_passesStrictMedical(dish, profile.conditions)) {
      return false;
    }
    return true;
  }

  static RecommendationCandidate? pickCandidateForPlan(
    List<RecommendationCandidate> candidates,
    UserProfile? profile, {
    required DishType mealType,
    List<String> recentKeys = const <String>[],
    List<String> recentCuisines = const <String>[],
    List<String> excludeKeys = const <String>[],
    Map<String, int> usageCounts = const <String, int>{},
    Set<String> preferredIds = const <String>{},
    Map<String, int> order = const <String, int>{},
    List<PantryItem> pantryItems = const <PantryItem>[],
    double? remainingCalories,
    double? remainingProtein,
    bool proteinOverage = false,
    bool prioritizePantry = false,
    bool strictMedical = false,
    List<String> mustHaveIngredients = const <String>[],
    String? sessionContext,
    Map<String, int> weeklyDishUsage = const <String, int>{},
    Map<String, int> weeklyPrimaryIngredientUsage = const <String, int>{},
  }) {
    final ranked = rankRecommendationCandidates(
      candidates,
      profile,
      mealType: mealType,
      recentKeys: recentKeys,
      recentCuisines: recentCuisines,
      excludeKeys: excludeKeys,
      usageCounts: usageCounts,
      preferredIds: preferredIds,
      order: order,
      pantryItems: pantryItems,
      remainingCalories: remainingCalories,
      remainingProtein: remainingProtein,
      proteinOverage: proteinOverage,
      prioritizePantry: prioritizePantry,
      strictMedical: strictMedical,
      mustHaveIngredients: mustHaveIngredients,
      sessionContext: sessionContext,
      weeklyDishUsage: weeklyDishUsage,
      weeklyPrimaryIngredientUsage: weeklyPrimaryIngredientUsage,
    );
    if (ranked.isEmpty) return null;
    return ranked.first;
  }

  static Dish? pickDishForPlan(
    List<Dish> dishes,
    UserProfile? profile, {
    required DishType mealType,
    List<String> recentKeys = const <String>[],
    List<String> recentCuisines = const <String>[],
    List<String> excludeKeys = const <String>[],
    Map<String, int> usageCounts = const <String, int>{},
    Set<String> preferredIds = const <String>{},
    Map<String, int> order = const <String, int>{},
    List<PantryItem> pantryItems = const <PantryItem>[],
    double? remainingCalories,
    double? remainingProtein,
    bool proteinOverage = false,
    bool prioritizePantry = false,
    bool strictMedical = false,
    List<String> mustHaveIngredients = const <String>[],
    String? sessionContext,
    RecommendationSource candidateSource = RecommendationSource.unknown,
    Map<String, int> weeklyDishUsage = const <String, int>{},
    Map<String, int> weeklyPrimaryIngredientUsage = const <String, int>{},
  }) {
    final ranked = rankDishesForProfile(
      dishes,
      profile,
      mealType: mealType,
      recentKeys: recentKeys,
      recentCuisines: recentCuisines,
      excludeKeys: excludeKeys,
      usageCounts: usageCounts,
      preferredIds: preferredIds,
      order: order,
      pantryItems: pantryItems,
      remainingCalories: remainingCalories,
      remainingProtein: remainingProtein,
      proteinOverage: proteinOverage,
      prioritizePantry: prioritizePantry,
      strictMedical: strictMedical,
      mustHaveIngredients: mustHaveIngredients,
      sessionContext: sessionContext,
      candidateSource: candidateSource,
      weeklyDishUsage: weeklyDishUsage,
      weeklyPrimaryIngredientUsage: weeklyPrimaryIngredientUsage,
    );
    if (ranked.isEmpty) return null;
    return ranked.first;
  }

  static List<Dish> rankDishesForProfile(
    List<Dish> dishes,
    UserProfile? profile, {
    DishType? mealType,
    List<String> recentKeys = const <String>[],
    List<String> recentCuisines = const <String>[],
    List<String> excludeKeys = const <String>[],
    Map<String, int> usageCounts = const <String, int>{},
    Set<String> preferredIds = const <String>{},
    Map<String, int> order = const <String, int>{},
    List<PantryItem> pantryItems = const <PantryItem>[],
    double? remainingCalories,
    double? remainingProtein,
    bool proteinOverage = false,
    bool prioritizePantry = false,
    bool strictMedical = false,
    List<String> mustHaveIngredients = const <String>[],
    String? sessionContext,
    RecommendationSource candidateSource = RecommendationSource.unknown,
    Map<String, int> weeklyDishUsage = const <String, int>{},
    Map<String, int> weeklyPrimaryIngredientUsage = const <String, int>{},
  }) {
    return rankRecommendationCandidates(
      dishes
          .map(
            (dish) => RecommendationCandidate(
              dish: dish,
              source: candidateSource,
            ),
          )
          .toList(growable: false),
      profile,
      mealType: mealType,
      recentKeys: recentKeys,
      recentCuisines: recentCuisines,
      excludeKeys: excludeKeys,
      usageCounts: usageCounts,
      preferredIds: preferredIds,
      order: order,
      pantryItems: pantryItems,
      remainingCalories: remainingCalories,
      remainingProtein: remainingProtein,
      proteinOverage: proteinOverage,
      prioritizePantry: prioritizePantry,
      strictMedical: strictMedical,
      mustHaveIngredients: mustHaveIngredients,
      sessionContext: sessionContext,
      weeklyDishUsage: weeklyDishUsage,
      weeklyPrimaryIngredientUsage: weeklyPrimaryIngredientUsage,
    ).map((candidate) => candidate.dish).toList(growable: false);
  }

  static List<RecommendationCandidate> rankRecommendationCandidates(
    List<RecommendationCandidate> candidates,
    UserProfile? profile, {
    DishType? mealType,
    List<String> recentKeys = const <String>[],
    List<String> recentCuisines = const <String>[],
    List<String> excludeKeys = const <String>[],
    Map<String, int> usageCounts = const <String, int>{},
    Set<String> preferredIds = const <String>{},
    Map<String, int> order = const <String, int>{},
    List<PantryItem> pantryItems = const <PantryItem>[],
    double? remainingCalories,
    double? remainingProtein,
    bool proteinOverage = false,
    bool prioritizePantry = false,
    bool strictMedical = false,
    List<String> mustHaveIngredients = const <String>[],
    String? sessionContext,
    Map<String, int> weeklyDishUsage = const <String, int>{},
    Map<String, int> weeklyPrimaryIngredientUsage = const <String, int>{},
  }) {
    if (candidates.isEmpty) {
      return const <RecommendationCandidate>[];
    }

    final blocked = excludeKeys.map(normalizeRecommendationValue).toSet();
    final recent = <String>{
      ...recentKeys.map(normalizeRecommendationValue),
      ...(profile?.recommendationSignals?.recentDishKeys ?? const <String>[])
          .map(normalizeRecommendationValue),
    };
    final normalizedRecentCuisines = recentCuisines
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toSet();
    final pantryStock = pantryItems
        .map((item) => normalizeRecommendationValue(item.name))
        .where((value) => value.isNotEmpty)
        .toList(growable: false);
    final resolvedMustHaveIngredients =
        mustHaveIngredients.isNotEmpty
            ? mustHaveIngredients
                .map(normalizeRecommendationValue)
                .where((value) => value.isNotEmpty)
                .toList(growable: false)
            : _mustHaveIngredientsFromProfile(profile);

    final basePool = _dedupeCandidates(
      candidates.where((candidate) {
        final dish = candidate.dish;
        final key = recommendationDishKey(dish);
        final id = normalizeRecommendationValue(dish.id);
        if (key.isEmpty || blocked.contains(key) || blocked.contains(id)) {
          return false;
        }
        if (mealType != null &&
            mealType != DishType.breakfast &&
            (dish.type == DishType.breakfast || dish.type == DishType.snack)) {
          return false;
        }
        if (mealType == null &&
            (profile?.mealsPerDay ?? 2) <= 2 &&
            (dish.type == DishType.breakfast || dish.type == DishType.snack)) {
          return false;
        }
        return true;
      }).toList(growable: false),
    );
    if (basePool.isEmpty) {
      return const <RecommendationCandidate>[];
    }

    final dietCompatible = profile == null
        ? basePool
        : basePool
              .where(
                (candidate) => _matchesDietaryPreference(
                  candidate.dish,
                  profile.dietaryPreference,
                ),
              )
              .toList(growable: false);
    final dietPool = dietCompatible.isNotEmpty ? dietCompatible : basePool;

    final medicallySafe = strictMedical && profile != null
        ? dietPool
              .where(
                (candidate) =>
                    _passesStrictMedical(candidate.dish, profile.conditions),
              )
              .toList(growable: false)
        : dietPool;
    final scopedPool = medicallySafe.isNotEmpty ? medicallySafe : dietPool;

    final exactTypeMatches = mealType == null
        ? scopedPool
        : scopedPool
              .where((candidate) => candidate.dish.type == mealType)
              .toList(growable: false);
    final pool = exactTypeMatches.isNotEmpty ? exactTypeMatches : scopedPool;

    final ranked = pool
        .map((candidate) {
          final evaluated = _scoreRecommendationCandidate(
            candidate,
            profile,
            mealType: mealType,
            recentKeys: recent,
            recentCuisines: normalizedRecentCuisines,
            usageCounts: usageCounts,
            preferredIds: preferredIds,
            pantryStock: pantryStock,
            remainingCalories: remainingCalories,
            remainingProtein: remainingProtein,
            proteinOverage: proteinOverage,
            prioritizePantry: prioritizePantry,
            strictMedical: strictMedical,
            mustHaveIngredients: resolvedMustHaveIngredients,
            sessionContext: sessionContext,
            weeklyDishUsage: weeklyDishUsage,
            weeklyPrimaryIngredientUsage: weeklyPrimaryIngredientUsage,
          );
          return candidate.copyWith(
            rerankScore: evaluated.score,
            reasonTags: evaluated.reasonTags,
          );
        })
        .toList(growable: false)
      ..sort((left, right) {
        final scoreCompare =
            (right.rerankScore ?? 0).compareTo(left.rerankScore ?? 0);
        if (scoreCompare != 0) {
          return scoreCompare;
        }

        final sourceCompare = _sourcePriority(left.source).compareTo(
          _sourcePriority(right.source),
        );
        if (sourceCompare != 0) {
          return sourceCompare;
        }

        final usageCompare =
            (usageCounts[recommendationDishKey(left.dish)] ?? 0).compareTo(
              usageCounts[recommendationDishKey(right.dish)] ?? 0,
            );
        if (usageCompare != 0) {
          return usageCompare;
        }

        final leftPreferred = preferredIds.contains(left.dish.id) ? 1 : 0;
        final rightPreferred = preferredIds.contains(right.dish.id) ? 1 : 0;
        final preferredCompare = rightPreferred.compareTo(leftPreferred);
        if (preferredCompare != 0) {
          return preferredCompare;
        }

        final orderCompare =
            (order[left.dish.id] ?? 0).compareTo(order[right.dish.id] ?? 0);
        if (orderCompare != 0) {
          return orderCompare;
        }

        return recommendationDishKey(left.dish).compareTo(
          recommendationDishKey(right.dish),
        );
      });

    return ranked
        .asMap()
        .entries
        .map(
          (entry) => entry.value.copyWith(postRerankRank: entry.key + 1),
        )
        .toList(growable: false);
  }

  static ({
    double lunchCalories,
    double lunchProtein,
    double dinnerCalories,
    double dinnerProtein,
  }) splitTwoMealBudget(double totalCalories, double totalProtein) {
    final safeCalories =
        totalCalories.isFinite ? (totalCalories > 0 ? totalCalories : 0) : 0;
    final safeProtein =
        totalProtein.isFinite ? (totalProtein > 0 ? totalProtein : 0) : 0;
    return (
      lunchCalories: safeCalories * 0.4,
      lunchProtein: safeProtein * 0.4,
      dinnerCalories: safeCalories * 0.6,
      dinnerProtein: safeProtein * 0.6,
    );
  }

  static int _sourcePriority(RecommendationSource source) {
    switch (source) {
      case RecommendationSource.approved:
        return 0;
      case RecommendationSource.cached:
        return 1;
      case RecommendationSource.pinecone:
        return 2;
      case RecommendationSource.starter:
        return 3;
      case RecommendationSource.generated:
        return 4;
      case RecommendationSource.unknown:
        return 5;
    }
  }

  static List<RecommendationCandidate> _dedupeCandidates(
    List<RecommendationCandidate> candidates,
  ) {
    final seen = <String, RecommendationCandidate>{};
    for (final candidate in candidates) {
      final key = recommendationDishKey(candidate.dish);
      if (key.isEmpty) {
        continue;
      }
      final existing = seen[key];
      if (existing == null || _shouldReplaceCandidate(existing, candidate)) {
        seen[key] = candidate;
      }
    }
    return seen.values.toList(growable: false);
  }

  static bool _shouldReplaceCandidate(
    RecommendationCandidate current,
    RecommendationCandidate incoming,
  ) {
    final currentPriority = _sourcePriority(current.source);
    final incomingPriority = _sourcePriority(incoming.source);
    if (incomingPriority != currentPriority) {
      return incomingPriority < currentPriority;
    }

    final incomingSignal =
        incoming.retrievalScore ??
        incoming.score ??
        incoming.dish.matchScore ??
        0;
    final currentSignal =
        current.retrievalScore ?? current.score ?? current.dish.matchScore ?? 0;
    return incomingSignal > currentSignal;
  }

  static ({double score, List<String> reasonTags}) _scoreRecommendationCandidate(
    RecommendationCandidate candidate,
    UserProfile? profile, {
    required DishType? mealType,
    required Set<String> recentKeys,
    required Set<String> recentCuisines,
    required Map<String, int> usageCounts,
    required Set<String> preferredIds,
    required List<String> pantryStock,
    required double? remainingCalories,
    required double? remainingProtein,
    required bool proteinOverage,
    required bool prioritizePantry,
    required bool strictMedical,
    required List<String> mustHaveIngredients,
    required String? sessionContext,
    required Map<String, int> weeklyDishUsage,
    required Map<String, int> weeklyPrimaryIngredientUsage,
  }) {
    final ranking = RecommendationConfigService.instance.config.ranking;
    var score = 100.0;
    final dish = candidate.dish;
    final key = recommendationDishKey(dish);
    final combinedTags = _combinedTags(dish);
    final signalTokens = buildRecommendationSignalTokens(dish);
    final cuisines = (profile?.cuisines ?? const <String>[])
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toList(growable: false);
    final preferredTypes = _preferredTypes(profile);
    final spicePreference = normalizeRecommendationValue(
      profile?.spicePreference ?? 'Any',
    );
    final conditions = profile?.conditions ?? const <HealthCondition>[];
    final likedDishes = profile?.likedDishes ?? const <String>[];
    final dislikedDishes = profile?.dislikedDishes ?? const <String>[];
    final dietaryPreference = profile?.dietaryPreference ?? 'Any';
    final signalMemory = profile?.recommendationSignals;
    final dishCalories = dish.macros.calories;
    final dishProtein = dish.macros.protein;
    final normalizedSessionContext = normalizeRecommendationValue(
      sessionContext ?? '',
    );
    final reduceSweetBreakfasts =
        normalizeRecommendationValue(profile?.sweetBreakfastPreference ?? '') ==
        'reduce';
    final reasonEntries = <({String tag, double weight})>[];

    void addReason(String tag, double weight) {
      if (weight > 0) {
        reasonEntries.add((tag: tag, weight: weight));
      }
    }

    if (mealType != null && dish.type == mealType) {
      final weight = ranking['mealTypeExact'] ?? 30;
      score += weight;
      addReason('meal_type_fit', weight);
    } else if (preferredTypes.contains(dish.type)) {
      final weight = ranking['preferredMealType'] ?? 14;
      score += weight;
      addReason('meal_type_fit', weight);
    } else if ((profile?.mealsPerDay ?? 2) <= 2 &&
        dish.type == DishType.breakfast) {
      score += ranking['breakfastPenaltyTwoMeals'] ?? -24;
    } else if (dish.type == DishType.snack) {
      score += ranking['snackPenalty'] ?? -16;
    }

    score += (usageCounts[key] ?? 0) * (ranking['usagePenalty'] ?? -14);
    if (recentKeys.contains(key) ||
        recentKeys.contains(normalizeRecommendationValue(dish.id))) {
      score += ranking['recentPenalty'] ?? -18;
    }

    if (preferredIds.contains(dish.id)) {
      final weight = ranking['preferredIdBoost'] ?? 14;
      score += weight;
      addReason('preferred_dish', weight);
    }
    if (dish.isStaple ?? false) {
      score += ranking['stapleBoost'] ?? 10;
    }

    if (cuisines.any(
      (cuisine) => _matchesCuisine(
        cuisine,
        normalizeRecommendationValue(dish.cuisine),
      ),
    )) {
      final weight = ranking['cuisineBoost'] ?? 18;
      score += weight;
      addReason('cuisine_match', weight);
    }

    if (recentCuisines.contains(normalizeRecommendationValue(dish.cuisine))) {
      score += ranking['cuisineFatiguePenalty'] ?? -10;
    }

    final matchesDiet = _matchesDietaryPreference(dish, dietaryPreference);
    if (normalizeRecommendationValue(dietaryPreference) != 'any') {
      final weight = matchesDiet
          ? (ranking['dietMatchBoost'] ?? 12)
          : (ranking['dietMismatchPenalty'] ?? -28);
      score += weight;
      if (matchesDiet) {
        addReason('diet_fit', weight);
      }
    }

    score += _scoreTokenMap(
      signalTokens.cuisines,
      signalMemory?.positiveCuisines,
      ranking['positiveCuisineUnit'] ?? 6,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.cuisines,
      signalMemory?.negativeCuisines,
      ranking['negativeCuisineUnit'] ?? -6,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.ingredients,
      signalMemory?.positiveIngredients,
      ranking['positiveIngredientUnit'] ?? 4,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.ingredients,
      signalMemory?.negativeIngredients,
      ranking['negativeIngredientUnit'] ?? -4,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.tags,
      signalMemory?.positiveTags,
      ranking['positiveTagUnit'] ?? 3,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.tags,
      signalMemory?.negativeTags,
      ranking['negativeTagUnit'] ?? -3,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.mealTypes,
      signalMemory?.positiveMealTypes,
      ranking['positiveMealTypeUnit'] ?? 2,
      ranking['signalBoostCap'] ?? 18,
    );
    score += _scoreTokenMap(
      signalTokens.mealTypes,
      signalMemory?.negativeMealTypes,
      ranking['negativeMealTypeUnit'] ?? -2,
      ranking['signalBoostCap'] ?? 18,
    );

    if (_matchesPreferenceSignal(dish, likedDishes)) {
      final weight = ranking['likedFallbackBoost'] ?? 8;
      score += weight;
      addReason('liked_history', weight);
    }
    if (_matchesPreferenceSignal(dish, dislikedDishes)) {
      score += ranking['dislikedFallbackPenalty'] ?? -10;
    }

    final pantryCoverage =
        pantryStock.isEmpty ? 0.0 : _getPantryCoverage(dish, pantryStock);
    if (pantryCoverage > 0) {
      final pantryBoost =
          pantryCoverage * (ranking['pantryCoverageUnit'] ?? 10) +
          (prioritizePantry
              ? (ranking['pantryStrongBoost'] ?? 16)
              : (ranking['pantryLightBoost'] ?? 6));
      score += pantryBoost;
      addReason('uses_pantry', pantryBoost);
    }

    final mustHaveMatches = _countMustHaveMatches(dish, mustHaveIngredients);
    if (mustHaveMatches > 0) {
      final mustHaveBoost =
          (ranking['mustHaveIngredientBoost'] ?? 16) * mustHaveMatches;
      score += mustHaveBoost;
      addReason('must_have_ingredient', mustHaveBoost);
    }

    final weeklyDishPenalty =
        (weeklyDishUsage[key] ?? 0) *
        (ranking['weeklyDuplicateDishPenalty'] ?? -20);
    score += weeklyDishPenalty;

    final normalizedPrimaryIngredient = normalizeRecommendationValue(
      dish.primaryIngredient ?? '',
    );
    final primaryIngredientPenalty = normalizedPrimaryIngredient.isEmpty
        ? 0.0
        : (weeklyPrimaryIngredientUsage[normalizedPrimaryIngredient] ?? 0) *
              (ranking['weeklyDuplicatePrimaryIngredientPenalty'] ?? -12);
    score += primaryIngredientPenalty;
    if ((weeklyDishUsage[key] ?? 0) == 0 && primaryIngredientPenalty == 0) {
      final varietyBoost = ranking['varietyBoost'] ?? 6;
      score += varietyBoost;
      addReason('variety_boost', varietyBoost);
    }

    if (remainingCalories != null) {
      if (remainingCalories <= 0) {
        if (dishCalories >= 320) {
          score += ranking['remainingCaloriesZeroHighPenalty'] ?? -24;
        } else if (dishCalories <= 220) {
          score += ranking['remainingCaloriesZeroLowBoost'] ?? 8;
        }
      } else if (dishCalories > remainingCalories * 1.2) {
        score += ranking['remainingCaloriesHighPenalty'] ?? -28;
      } else if (dishCalories > remainingCalories) {
        score += ranking['remainingCaloriesSoftPenalty'] ?? -12;
      } else if (dishCalories >= remainingCalories * 0.5) {
        final weight = ranking['remainingCaloriesTargetBoost'] ?? 14;
        score += weight;
        addReason('calorie_fit', weight);
      } else if (dishCalories <= remainingCalories * 0.3) {
        score += ranking['remainingCaloriesLowPenalty'] ?? -4;
      }
    }

    if (remainingProtein != null && remainingProtein > 10) {
      if (dishProtein >= 20) {
        final weight = ranking['remainingProteinHighBoost'] ?? 18;
        score += weight;
        addReason('high_protein', weight);
      } else if (dishProtein >= 10) {
        final weight = ranking['remainingProteinMediumBoost'] ?? 8;
        score += weight;
        addReason('high_protein', weight);
      } else {
        score += ranking['remainingProteinLowPenalty'] ?? -5;
      }
    }
    if (remainingProtein != null && remainingProtein <= 0) {
      if (dishProtein >= 20) {
        score += ranking['proteinOverTargetHighPenalty'] ?? -16;
      } else if (dishProtein >= 10) {
        score += ranking['proteinOverTargetMediumPenalty'] ?? -6;
      }
    }
    if (proteinOverage && dishProtein >= 20) {
      score += ranking['proteinOveragePenalty'] ?? -10;
    }

    if (spicePreference == 'hot') {
      score += _isSpicy(combinedTags)
          ? (ranking['spicyHotBoost'] ?? 10)
          : (ranking['spicyHotPenalty'] ?? -6);
    } else if (spicePreference == 'medium') {
      score += _isSpicy(combinedTags) ? (ranking['spicyMediumBoost'] ?? 4) : 0;
    } else if (spicePreference == 'mild' || spicePreference == 'low') {
      score += _isSpicy(combinedTags)
          ? (ranking['spicyMildPenalty'] ?? -14)
          : _isGentle(combinedTags)
              ? (ranking['gentleMildBoost'] ?? 10)
              : (ranking['neutralMildBoost'] ?? 4);
    }

    if (strictMedical && !_passesStrictMedical(dish, conditions)) {
      score += ranking['strictMedicalPenalty'] ?? -24;
    }
    final medicalDelta = _medicalScore(
      dish,
      profile,
      strictMedical: strictMedical,
      combinedTags: combinedTags,
    );
    score += medicalDelta;
    if (medicalDelta > 0) {
      if (_hasLowGiSignal(combinedTags) || dish.glycemicIndex == 'Low') {
        addReason('low_gi', medicalDelta);
      }
      if (_hasHeartFriendlySignal(combinedTags)) {
        addReason('heart_friendly', medicalDelta);
      }
      if (_hasHighProteinSignal(combinedTags) || dish.macros.protein >= 18) {
        addReason('high_protein', medicalDelta);
      }
      if (_hasSatietySignal(combinedTags)) {
        addReason('satiety_fit', medicalDelta);
      }
    }

    if (reduceSweetBreakfasts &&
        dish.type == DishType.breakfast &&
        _hasSweetSignal(combinedTags)) {
      score += ranking['sweetBreakfastPenalty'] ?? -12;
    }

    if (dish.matchScore != null) {
      score += (dish.matchScore! / (ranking['matchScoreDivisor'] ?? 20)).round();
    }

    if (candidate.source == RecommendationSource.approved ||
        candidate.source == RecommendationSource.cached) {
      addReason('trusted_local', 1);
    }

    if (normalizedSessionContext.isNotEmpty &&
        combinedTags.any(
          (tag) =>
              normalizedSessionContext.contains(tag) ||
              tag.contains(normalizedSessionContext),
        )) {
      addReason('session_match', 1);
    }

    final sortedReasons = [...reasonEntries]
      ..sort((left, right) => right.weight.compareTo(left.weight));
    final seenTags = <String>{};
    final reasonTags = <String>[];
    for (final entry in sortedReasons) {
      if (!seenTags.add(entry.tag)) {
        continue;
      }
      reasonTags.add(entry.tag);
      if (reasonTags.length >= 5) {
        break;
      }
    }

    return (score: score, reasonTags: reasonTags);
  }

  static double _scoreTokenMap(
    List<String> tokens,
    Map<String, double>? signalMap,
    double unit,
    double signalBoostCap,
  ) {
    if (signalMap == null || signalMap.isEmpty || tokens.isEmpty) {
      return 0;
    }

    final rawScore = tokens.fold<double>(
      0,
      (sum, token) => sum + ((signalMap[token] ?? 0) * unit),
    );
    if (rawScore > 0) {
      return rawScore > signalBoostCap ? signalBoostCap : rawScore;
    }
    return rawScore < -signalBoostCap ? -signalBoostCap : rawScore;
  }

  static double _medicalScore(
    Dish dish,
    UserProfile? profile, {
    required bool strictMedical,
    required List<String> combinedTags,
  }) {
    final conditions = profile?.conditions ?? const <HealthCondition>[];
    if (conditions.isEmpty) return 0;
    final ranking = RecommendationConfigService.instance.config.ranking;
    var score = 0.0;

    final lowGi = _hasLowGiSignal(combinedTags);
    final heartFriendly = _hasHeartFriendlySignal(combinedTags);
    final salty = _hasSaltySignal(combinedTags);
    final highProtein = _hasHighProteinSignal(combinedTags);
    final sweet = _hasSweetSignal(combinedTags);
    final satiating = _hasSatietySignal(combinedTags);
    final tighterGlycemicControl =
        normalizeRecommendationValue(profile?.glycemicMode ?? '') ==
        'tighter control';
    final highProteinPreference =
        normalizeRecommendationValue(profile?.proteinPriority ?? '') == 'high';
    final highSatietyPreference =
        normalizeRecommendationValue(profile?.satietyPriority ?? '') == 'high';
    final lowSodiumPreference =
        normalizeRecommendationValue(profile?.sodiumSensitivity ?? '') ==
        'low sodium';
    final reduceSweetBreakfasts =
        normalizeRecommendationValue(profile?.sweetBreakfastPreference ?? '') ==
        'reduce';

    if (conditions.contains(HealthCondition.diabetes) ||
        conditions.contains(HealthCondition.pcos)) {
      if (dish.glycemicIndex == 'Low' || lowGi) {
        score += ranking['healthLowGiBoost'] ?? 18;
        if (tighterGlycemicControl) {
          score += ranking['diabetesTighterControlBoost'] ?? 8;
        }
      } else if ((strictMedical && dish.macros.carbs >= 45) ||
          (tighterGlycemicControl && dish.macros.carbs >= 35)) {
        score += ranking['healthHighCarbPenalty'] ?? -18;
        if (tighterGlycemicControl) {
          score += ranking['diabetesTighterControlCarbPenalty'] ?? -14;
        }
      }
    }

    if (conditions.contains(HealthCondition.hypertension)) {
      if (heartFriendly) {
        score += ranking['heartFriendlyBoost'] ?? 16;
        if (lowSodiumPreference) {
          score += ranking['sodiumSensitivityBoost'] ?? 8;
        }
      } else if ((strictMedical && salty) || (lowSodiumPreference && salty)) {
        score += ranking['saltyPenalty'] ?? -14;
        if (lowSodiumPreference) {
          score += ranking['sodiumSensitivityPenalty'] ?? -12;
        }
      }
    }

    if (conditions.contains(HealthCondition.pcos) &&
        (highProtein || dish.macros.protein >= 18)) {
      score += ranking['pcosProteinBoost'] ?? 8;
    }

    if (highProteinPreference && (highProtein || dish.macros.protein >= 18)) {
      score += ranking['proteinPriorityBoost'] ?? 10;
    }

    if (highSatietyPreference && (satiating || dish.macros.protein >= 14)) {
      score += ranking['satietyPriorityBoost'] ?? 8;
    }

    if (reduceSweetBreakfasts &&
        dish.type == DishType.breakfast &&
        sweet) {
      score += ranking['sweetBreakfastPenalty'] ?? -12;
    }

    return score;
  }

  static Set<DishType> _preferredTypes(UserProfile? profile) {
    if ((profile?.mealsPerDay ?? 2) <= 2) {
      return const <DishType>{DishType.lunch, DishType.dinner};
    }
    return const <DishType>{
      DishType.breakfast,
      DishType.lunch,
      DishType.dinner,
    };
  }

  static List<String> _combinedTags(Dish dish) {
    return <String>[
      dish.name,
      dish.localName,
      dish.description,
      dish.cuisine,
      dish.primaryIngredient ?? '',
      ...dish.tags,
      ...(dish.healthTags ?? const <String>[]),
      ...dish.ingredients.map((ingredient) => ingredient.name),
      dish.flavorProfile ?? '',
      dish.textureProfile ?? '',
      dish.glycemicIndex ?? '',
    ]
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toList(growable: false);
  }

  static double _getPantryCoverage(Dish dish, List<String> pantryStock) {
    if (pantryStock.isEmpty) {
      return 0;
    }

    final ingredients = <String>[
      dish.primaryIngredient ?? '',
      ...dish.ingredients.map((ingredient) => ingredient.name),
      dish.name,
      dish.localName,
    ]
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toList(growable: false);
    if (ingredients.isEmpty) {
      return 0;
    }

    final matched = ingredients.where(
      (ingredient) => pantryStock.any(
        (item) => ingredient.contains(item) || item.contains(ingredient),
      ),
    );
    return matched.length / ingredients.length;
  }

  static int _countMustHaveMatches(Dish dish, List<String> mustHaveIngredients) {
    if (mustHaveIngredients.isEmpty) {
      return 0;
    }

    final haystack = <String>[
      dish.name,
      dish.localName,
      dish.description,
      dish.primaryIngredient ?? '',
      ...dish.tags,
      ...dish.ingredients.map((ingredient) => ingredient.name),
    ].map(normalizeRecommendationValue).join(' ');

    return mustHaveIngredients
        .where((ingredient) => haystack.contains(ingredient))
        .length;
  }

  static List<String> _mustHaveIngredientsFromProfile(UserProfile? profile) {
    final raw = profile?.customNotes ?? '';
    if (raw.trim().isEmpty) {
      return const <String>[];
    }

    final match = RegExp(
      r'must-have\s*:\s*([^\.]+)',
      caseSensitive: false,
    ).firstMatch(raw);
    final text = match?.group(1) ?? '';
    if (text.trim().isEmpty) {
      return const <String>[];
    }

    return text
        .split(',')
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toList(growable: false);
  }

  static bool _matchesCuisine(String preferred, String actual) {
    return preferred == actual ||
        preferred.contains(actual) ||
        actual.contains(preferred);
  }

  static bool _matchesDietaryPreference(Dish dish, String dietaryPreference) {
    final normalized = normalizeRecommendationValue(dietaryPreference);
    if (normalized.isEmpty || normalized == 'any') {
      return true;
    }

    final combinedTags = _combinedTags(dish);
    final nonVeg = _isNonVegetarianDish(combinedTags);
    final hasEgg = _containsEggSignal(combinedTags);
    final hasDairy = dish.allergens.contains(Allergen.dairy) ||
        combinedTags.any(
          (tag) => tag.contains('paneer') || tag.contains('yogurt'),
        );
    final glutenFree = combinedTags.any(
      (tag) => tag.contains('gluten-free') || tag.contains('gluten free'),
    );
    final lowCarb = combinedTags.any(
      (tag) =>
          tag.contains('low-carb') ||
          tag.contains('low carb') ||
          tag.contains('keto'),
    );
    final highProtein = combinedTags.any(
      (tag) => tag.contains('high protein'),
    );

    if (normalized == 'vegan') {
      return !nonVeg && !hasEgg && !hasDairy;
    }
    if (normalized == 'vegetarian') {
      return !nonVeg && !hasEgg;
    }
    if (_isNonVegetarianPreference(normalized)) {
      return nonVeg;
    }
    if (normalized == 'high protein') {
      return highProtein || dish.macros.protein >= 18;
    }
    if (normalized == 'keto') {
      return lowCarb && dish.macros.carbs <= 18;
    }
    if (normalized == 'gluten-free' || normalized == 'gluten free') {
      return glutenFree || !dish.allergens.contains(Allergen.gluten);
    }
    if (normalized == 'paleo') {
      return !hasDairy &&
          !dish.allergens.contains(Allergen.gluten) &&
          dish.macros.carbs <= 25;
    }

    return true;
  }

  static bool _matchesPreferenceSignal(Dish dish, List<String> preferences) {
    if (preferences.isEmpty) return false;
    final signals = <String>[
      dish.name,
      dish.localName,
      dish.primaryIngredient ?? '',
      ...dish.ingredients.map((ingredient) => ingredient.name),
      ...dish.tags,
    ]
        .map(normalizeRecommendationValue)
        .where((value) => value.isNotEmpty)
        .toList(growable: false);

    for (final preference in preferences) {
      final normalized = normalizeRecommendationValue(preference);
      if (normalized.length < 3) {
        continue;
      }
      final matched = signals.any(
        (signal) => signal.contains(normalized) || normalized.contains(signal),
      );
      if (matched) return true;
    }
    return false;
  }

  static bool _passesStrictMedical(
    Dish dish,
    List<HealthCondition> conditions,
  ) {
    if (conditions.isEmpty) return true;
    final combinedTags = _combinedTags(dish);
    final lowGi = _hasLowGiSignal(combinedTags);
    final salty = _hasSaltySignal(combinedTags);
    final heartFriendly = _hasHeartFriendlySignal(combinedTags);

    if ((conditions.contains(HealthCondition.diabetes) ||
            conditions.contains(HealthCondition.pcos)) &&
        dish.glycemicIndex == 'High' &&
        !lowGi) {
      return false;
    }
    if ((conditions.contains(HealthCondition.diabetes) ||
            conditions.contains(HealthCondition.pcos)) &&
        !lowGi &&
        dish.macros.carbs >= 45) {
      return false;
    }
    if (conditions.contains(HealthCondition.hypertension) &&
        salty &&
        !heartFriendly) {
      return false;
    }
    return true;
  }

  static bool _isSpicy(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('spicy') ||
          tag.contains('hot') ||
          tag.contains('masala') ||
          tag.contains('chilli') ||
          tag.contains('pepper'),
    );
  }

  static bool _isGentle(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('gentle') ||
          tag.contains('light') ||
          tag.contains('comfort') ||
          tag.contains('easy-to-digest') ||
          tag.contains('easy to digest'),
    );
  }

  static bool _hasLowGiSignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('diabetic') ||
          tag.contains('low gi') ||
          tag.contains('low-carb') ||
          tag.contains('low carb') ||
          tag.contains('fiber rich'),
    );
  }

  static bool _hasHeartFriendlySignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('heart') ||
          tag.contains('low sodium') ||
          tag.contains('low-sodium'),
    );
  }

  static bool _hasSaltySignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('salty') ||
          tag.contains('pickle') ||
          tag.contains('achar'),
    );
  }

  static bool _hasHighProteinSignal(List<String> combinedTags) {
    return combinedTags.any((tag) => tag.contains('high protein'));
  }

  static bool _hasSweetSignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('sweet') ||
          tag.contains('sugar') ||
          tag.contains('dessert') ||
          tag.contains('jaggery') ||
          tag.contains('honey'),
    );
  }

  static bool _hasSatietySignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          tag.contains('filling') ||
          tag.contains('satiety') ||
          tag.contains('fiber rich') ||
          tag.contains('whole grain') ||
          tag.contains('comfort'),
    );
  }

  static bool _isNonVegetarianDish(List<String> combinedTags) {
    final nonVegWords = <String>{
      'non-veg',
      'non veg',
      'nonvegetarian',
      'non-vegetarian',
      'chicken',
      'fish',
      'prawn',
      'mutton',
      'lamb',
      'beef',
      'pork',
      'egg',
      'anda',
    };
    return combinedTags.any((tag) {
      if (_containsEggSafeWord(tag)) {
        return false;
      }
      return nonVegWords.any((word) => tag.contains(word));
    });
  }

  static bool _containsEggSignal(List<String> combinedTags) {
    return combinedTags.any(
      (tag) =>
          !_containsEggSafeWord(tag) &&
          (tag.contains('egg') || tag.contains('anda')),
    );
  }

  static bool _containsEggSafeWord(String value) {
    return value.contains('eggplant') ||
        value.contains('baingan') ||
        value.contains('brinjal');
  }

  static bool _isNonVegetarianPreference(String value) {
    return value == 'non-vegetarian' ||
        value == 'non vegetarian' ||
        value == 'nonveg';
  }
}
