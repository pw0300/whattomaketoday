class RecommendationSignals {
  final Map<String, double>? positiveCuisines;
  final Map<String, double>? negativeCuisines;
  final Map<String, double>? positiveIngredients;
  final Map<String, double>? negativeIngredients;
  final Map<String, double>? positiveTags;
  final Map<String, double>? negativeTags;
  final Map<String, double>? positiveMealTypes;
  final Map<String, double>? negativeMealTypes;
  final List<String>? recentDishKeys;
  final int? lastUpdated;

  const RecommendationSignals({
    this.positiveCuisines,
    this.negativeCuisines,
    this.positiveIngredients,
    this.negativeIngredients,
    this.positiveTags,
    this.negativeTags,
    this.positiveMealTypes,
    this.negativeMealTypes,
    this.recentDishKeys,
    this.lastUpdated,
  });

  factory RecommendationSignals.fromJson(Map<String, dynamic> json) {
    return RecommendationSignals(
      positiveCuisines: _parseSignalMap(json['positiveCuisines']),
      negativeCuisines: _parseSignalMap(json['negativeCuisines']),
      positiveIngredients: _parseSignalMap(json['positiveIngredients']),
      negativeIngredients: _parseSignalMap(json['negativeIngredients']),
      positiveTags: _parseSignalMap(json['positiveTags']),
      negativeTags: _parseSignalMap(json['negativeTags']),
      positiveMealTypes: _parseSignalMap(json['positiveMealTypes']),
      negativeMealTypes: _parseSignalMap(json['negativeMealTypes']),
      recentDishKeys: (json['recentDishKeys'] as List<dynamic>?)
          ?.map((value) => value.toString())
          .toList(growable: false),
      lastUpdated: (json['lastUpdated'] as num?)?.toInt(),
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
    if (positiveCuisines != null && positiveCuisines!.isNotEmpty)
      'positiveCuisines': positiveCuisines,
    if (negativeCuisines != null && negativeCuisines!.isNotEmpty)
      'negativeCuisines': negativeCuisines,
    if (positiveIngredients != null && positiveIngredients!.isNotEmpty)
      'positiveIngredients': positiveIngredients,
    if (negativeIngredients != null && negativeIngredients!.isNotEmpty)
      'negativeIngredients': negativeIngredients,
    if (positiveTags != null && positiveTags!.isNotEmpty)
      'positiveTags': positiveTags,
    if (negativeTags != null && negativeTags!.isNotEmpty)
      'negativeTags': negativeTags,
    if (positiveMealTypes != null && positiveMealTypes!.isNotEmpty)
      'positiveMealTypes': positiveMealTypes,
    if (negativeMealTypes != null && negativeMealTypes!.isNotEmpty)
      'negativeMealTypes': negativeMealTypes,
    if (recentDishKeys != null && recentDishKeys!.isNotEmpty)
      'recentDishKeys': recentDishKeys,
    if (lastUpdated != null) 'lastUpdated': lastUpdated,
  };

  static Map<String, double>? _parseSignalMap(dynamic source) {
    if (source is! Map) {
      return null;
    }
    final next = <String, double>{};
    source.forEach((key, value) {
      if (value is num) {
        next[key.toString()] = value.toDouble();
      }
    });
    return next.isEmpty ? null : next;
  }
}