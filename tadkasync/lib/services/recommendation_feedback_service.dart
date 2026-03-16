import '../models/models.dart';
import 'recommendation_config_service.dart';

const Set<String> _positiveOutcomes = <String>{
  'shown',
  'liked',
  'planned',
  'cooked',
};

const Set<String> _strongPositiveOutcomes = <String>{
  'liked',
  'cooked',
};

String normalizeRecommendationValue(String value) {
  return value.trim().toLowerCase();
}

String recommendationDishKey(Dish dish) {
  final localName = normalizeRecommendationValue(dish.localName);
  if (localName.isNotEmpty) {
    return localName;
  }
  return normalizeRecommendationValue(dish.name);
}

class RecommendationSignalTokens {
  final List<String> cuisines;
  final List<String> ingredients;
  final List<String> tags;
  final List<String> mealTypes;

  const RecommendationSignalTokens({
    required this.cuisines,
    required this.ingredients,
    required this.tags,
    required this.mealTypes,
  });
}

RecommendationSignalTokens buildRecommendationSignalTokens(Dish dish) {
  return RecommendationSignalTokens(
    cuisines: _dedupeTokens(<String?>[dish.cuisine]),
    ingredients: _dedupeTokens(<String?>[
      dish.primaryIngredient,
      ...dish.ingredients.map((ingredient) => ingredient.name),
    ]),
    tags: _dedupeTokens(<String?>[
      ...dish.tags,
      ...(dish.healthTags ?? const <String>[]),
      dish.flavorProfile,
      dish.textureProfile,
      dish.glycemicIndex,
    ]),
    mealTypes: <String>[_dishTypeLabel(dish.type)],
  );
}

UserProfile applyRecommendationOutcomeToProfile(
  UserProfile profile,
  Dish dish,
  String outcome,
) {
  final config = RecommendationConfigService.instance.config;
  final signalCaps = config.caps;
  final feedbackWeights = config.feedback;
  final currentSignals = profile.recommendationSignals;
  final tokens = buildRecommendationSignalTokens(dish);
  final rawDelta = feedbackWeights[outcome] ?? 0;
  final delta = rawDelta.abs();
  final positive = _positiveOutcomes.contains(outcome);
  final recentDishKey = recommendationDishKey(dish);

  final nextSignals = RecommendationSignals(
    positiveCuisines: positive
        ? _updateSignalMap(
            currentSignals?.positiveCuisines,
            tokens.cuisines,
            delta,
            signalCaps['cuisineSignals'] ?? 20,
          )
        : _trimSignalMap(
            currentSignals?.positiveCuisines,
            signalCaps['cuisineSignals'] ?? 20,
          ),
    negativeCuisines: positive
        ? _trimSignalMap(
            currentSignals?.negativeCuisines,
            signalCaps['cuisineSignals'] ?? 20,
          )
        : _updateSignalMap(
            currentSignals?.negativeCuisines,
            tokens.cuisines,
            delta,
            signalCaps['cuisineSignals'] ?? 20,
          ),
    positiveIngredients: positive
        ? _updateSignalMap(
            currentSignals?.positiveIngredients,
            tokens.ingredients,
            delta,
            signalCaps['ingredientSignals'] ?? 40,
          )
        : _trimSignalMap(
            currentSignals?.positiveIngredients,
            signalCaps['ingredientSignals'] ?? 40,
          ),
    negativeIngredients: positive
        ? _trimSignalMap(
            currentSignals?.negativeIngredients,
            signalCaps['ingredientSignals'] ?? 40,
          )
        : _updateSignalMap(
            currentSignals?.negativeIngredients,
            tokens.ingredients,
            delta,
            signalCaps['ingredientSignals'] ?? 40,
          ),
    positiveTags: positive
        ? _updateSignalMap(
            currentSignals?.positiveTags,
            tokens.tags,
            delta,
            signalCaps['tagSignals'] ?? 40,
          )
        : _trimSignalMap(
            currentSignals?.positiveTags,
            signalCaps['tagSignals'] ?? 40,
          ),
    negativeTags: positive
        ? _trimSignalMap(
            currentSignals?.negativeTags,
            signalCaps['tagSignals'] ?? 40,
          )
        : _updateSignalMap(
            currentSignals?.negativeTags,
            tokens.tags,
            delta,
            signalCaps['tagSignals'] ?? 40,
          ),
    positiveMealTypes: positive
        ? _updateSignalMap(
            currentSignals?.positiveMealTypes,
            tokens.mealTypes,
            delta,
            signalCaps['mealTypeSignals'] ?? 8,
          )
        : _trimSignalMap(
            currentSignals?.positiveMealTypes,
            signalCaps['mealTypeSignals'] ?? 8,
          ),
    negativeMealTypes: positive
        ? _trimSignalMap(
            currentSignals?.negativeMealTypes,
            signalCaps['mealTypeSignals'] ?? 8,
          )
        : _updateSignalMap(
            currentSignals?.negativeMealTypes,
            tokens.mealTypes,
            delta,
            signalCaps['mealTypeSignals'] ?? 8,
          ),
    recentDishKeys: recentDishKey.isEmpty
        ? currentSignals?.recentDishKeys
        : _capList(
            <String>[
              ...(currentSignals?.recentDishKeys ?? const <String>[]),
              recentDishKey,
            ],
            signalCaps['recentDishKeys'] ?? 20,
          ),
    lastUpdated: DateTime.now().millisecondsSinceEpoch,
  );

  var likedDishes = profile.likedDishes ?? const <String>[];
  var dislikedDishes = profile.dislikedDishes ?? const <String>[];

  if (_strongPositiveOutcomes.contains(outcome)) {
    dislikedDishes = _removeValue(dislikedDishes, dish.name);
    likedDishes = _capList(
      <String>[..._removeValue(likedDishes, dish.name), dish.name],
      signalCaps['likedDishNames'] ?? 30,
    );
  } else if (outcome == 'disliked') {
    likedDishes = _removeValue(likedDishes, dish.name);
    dislikedDishes = _capList(
      <String>[..._removeValue(dislikedDishes, dish.name), dish.name],
      signalCaps['dislikedDishNames'] ?? 30,
    );
  }

  return UserProfile(
    uid: profile.uid,
    name: profile.name,
    allergens: profile.allergens,
    allergenNotes: profile.allergenNotes,
    conditions: profile.conditions,
    conditionNotes: profile.conditionNotes,
    healthReportSummary: profile.healthReportSummary,
    cuisines: profile.cuisines,
    cuisineNotes: profile.cuisineNotes,
    dietaryPreference: profile.dietaryPreference,
    customNotes: profile.customNotes,
    biometrics: profile.biometrics,
    dailyTargets: profile.dailyTargets,
    isOnboarded: profile.isOnboarded,
    credits: profile.credits,
    unlockedDishIds: profile.unlockedDishIds,
    spicePreference: profile.spicePreference,
    mealsPerDay: profile.mealsPerDay,
    likedDishes: likedDishes,
    dislikedDishes: dislikedDishes,
    adaptiveMacros: profile.adaptiveMacros,
    strictMedical: profile.strictMedical,
    recommendationSignals: nextSignals,
  );
}

String summarizeRecommendationSignals(RecommendationSignals? signals) {
  if (signals == null) {
    return '';
  }

  final likedCuisines = _topEntries(signals.positiveCuisines, 2);
  final likedIngredients = _topEntries(signals.positiveIngredients, 3);
  final likedTags = _topEntries(signals.positiveTags, 3);
  final avoidedCuisines = _topEntries(signals.negativeCuisines, 2);
  final avoidedIngredients = _topEntries(signals.negativeIngredients, 3);

  final parts = <String>[
    if (likedCuisines.isNotEmpty)
      'Taste signals: prioritise ${likedCuisines.join(', ')} cuisine.',
    if (likedIngredients.isNotEmpty)
      'Frequently liked ingredients: ${likedIngredients.join(', ')}.',
    if (likedTags.isNotEmpty)
      'Preferred qualities: ${likedTags.join(', ')}.',
    if (avoidedCuisines.isNotEmpty)
      'Downrank cuisines the user often rejects: ${avoidedCuisines.join(', ')}.',
    if (avoidedIngredients.isNotEmpty)
      'Avoid ingredients often rejected: ${avoidedIngredients.join(', ')}.',
  ];

  return parts.join(' ');
}

Map<String, double>? _trimSignalMap(
  Map<String, double>? source,
  int maxEntries,
) {
  if (source == null || source.isEmpty) {
    return null;
  }

  final sortedEntries = source.entries
      .where((entry) => entry.value.isFinite && entry.value > 0)
      .toList(growable: false)
    ..sort((left, right) => right.value.compareTo(left.value));

  if (sortedEntries.isEmpty) {
    return null;
  }

  return <String, double>{
    for (final entry in sortedEntries.take(maxEntries)) entry.key: entry.value,
  };
}

Map<String, double>? _updateSignalMap(
  Map<String, double>? source,
  List<String> tokens,
  double delta,
  int maxEntries,
) {
  if (tokens.isEmpty || delta <= 0) {
    return _trimSignalMap(source, maxEntries);
  }

  final next = <String, double>{...(source ?? const <String, double>{})};
  for (final token in tokens) {
    if (token.isEmpty) {
      continue;
    }
    next[token] = double.parse(((next[token] ?? 0) + delta).toStringAsFixed(3));
  }
  return _trimSignalMap(next, maxEntries);
}

List<String> _capList(List<String> items, int maxItems) {
  final next = <String>[];
  for (final item in items) {
    final normalized = normalizeRecommendationValue(item);
    if (normalized.isEmpty || next.contains(normalized)) {
      continue;
    }
    next.add(normalized);
  }
  if (next.length <= maxItems) {
    return next;
  }
  return next.sublist(next.length - maxItems);
}

List<String> _removeValue(List<String> items, String value) {
  final normalized = normalizeRecommendationValue(value);
  return items
      .where((item) => normalizeRecommendationValue(item) != normalized)
      .toList(growable: false);
}

List<String> _topEntries(Map<String, double>? source, int count) {
  if (source == null || source.isEmpty) {
    return const <String>[];
  }

  final entries = source.entries.toList(growable: false)
    ..sort((left, right) => right.value.compareTo(left.value));
  return entries.take(count).map((entry) => entry.key).toList(growable: false);
}

List<String> _dedupeTokens(List<String?> values) {
  final next = <String>[];
  for (final value in values) {
    final normalized = normalizeRecommendationValue(value ?? '');
    if (normalized.length < 2 || next.contains(normalized)) {
      continue;
    }
    next.add(normalized);
  }
  return next;
}

String _dishTypeLabel(DishType type) {
  return switch (type) {
    DishType.breakfast => 'Breakfast',
    DishType.lunch => 'Lunch',
    DishType.dinner => 'Dinner',
    DishType.snack => 'Snack',
  };
}