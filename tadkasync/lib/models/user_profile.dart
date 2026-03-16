import 'package:json_annotation/json_annotation.dart';
import 'enums.dart';
import 'macros.dart';
import 'biometrics.dart';
import 'recommendation_signals.dart';

part 'user_profile.g.dart';

@JsonSerializable()
class UserProfile {
  final String? uid;
  final String name;
  final List<Allergen> allergens;
  final String allergenNotes;
  final List<HealthCondition> conditions;
  final String conditionNotes;
  final String? healthReportSummary;
  final List<String> cuisines;
  final String cuisineNotes;
  final String dietaryPreference;
  final String customNotes;
  final Biometrics? biometrics;
  final Macros dailyTargets;
  final bool isOnboarded;
  final int credits;
  final List<String> unlockedDishIds;
  final String? spicePreference;
  final int? mealsPerDay;
  final List<String>? likedDishes;
  final List<String>? dislikedDishes;
  final bool? adaptiveMacros;
  final bool? strictMedical;
  final String? glycemicMode;
  final String? proteinPriority;
  final String? satietyPriority;
  final String? sodiumSensitivity;
  final String? sweetBreakfastPreference;
  final RecommendationSignals? recommendationSignals;

  UserProfile({
    this.uid,
    required this.name,
    required this.allergens,
    required this.allergenNotes,
    required this.conditions,
    required this.conditionNotes,
    this.healthReportSummary,
    required this.cuisines,
    required this.cuisineNotes,
    required this.dietaryPreference,
    required this.customNotes,
    this.biometrics,
    required this.dailyTargets,
    required this.isOnboarded,
    required this.credits,
    required this.unlockedDishIds,
    this.spicePreference,
    this.mealsPerDay,
    this.likedDishes,
    this.dislikedDishes,
    this.adaptiveMacros,
    this.strictMedical,
    this.glycemicMode,
    this.proteinPriority,
    this.satietyPriority,
    this.sodiumSensitivity,
    this.sweetBreakfastPreference,
    this.recommendationSignals,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) =>
      _$UserProfileFromJson(json);
  Map<String, dynamic> toJson() => _$UserProfileToJson(this);

  UserProfile copyWith({
    String? uid,
    String? name,
    List<Allergen>? allergens,
    String? allergenNotes,
    List<HealthCondition>? conditions,
    String? conditionNotes,
    String? healthReportSummary,
    List<String>? cuisines,
    String? cuisineNotes,
    String? dietaryPreference,
    String? customNotes,
    Biometrics? biometrics,
    Macros? dailyTargets,
    bool? isOnboarded,
    int? credits,
    List<String>? unlockedDishIds,
    String? spicePreference,
    int? mealsPerDay,
    List<String>? likedDishes,
    List<String>? dislikedDishes,
    bool? adaptiveMacros,
    bool? strictMedical,
    String? glycemicMode,
    String? proteinPriority,
    String? satietyPriority,
    String? sodiumSensitivity,
    String? sweetBreakfastPreference,
    RecommendationSignals? recommendationSignals,
  }) {
    return UserProfile(
      uid: uid ?? this.uid,
      name: name ?? this.name,
      allergens: allergens ?? this.allergens,
      allergenNotes: allergenNotes ?? this.allergenNotes,
      conditions: conditions ?? this.conditions,
      conditionNotes: conditionNotes ?? this.conditionNotes,
      healthReportSummary: healthReportSummary ?? this.healthReportSummary,
      cuisines: cuisines ?? this.cuisines,
      cuisineNotes: cuisineNotes ?? this.cuisineNotes,
      dietaryPreference: dietaryPreference ?? this.dietaryPreference,
      customNotes: customNotes ?? this.customNotes,
      biometrics: biometrics ?? this.biometrics,
      dailyTargets: dailyTargets ?? this.dailyTargets,
      isOnboarded: isOnboarded ?? this.isOnboarded,
      credits: credits ?? this.credits,
      unlockedDishIds: unlockedDishIds ?? this.unlockedDishIds,
      spicePreference: spicePreference ?? this.spicePreference,
      mealsPerDay: mealsPerDay ?? this.mealsPerDay,
      likedDishes: likedDishes ?? this.likedDishes,
      dislikedDishes: dislikedDishes ?? this.dislikedDishes,
      adaptiveMacros: adaptiveMacros ?? this.adaptiveMacros,
      strictMedical: strictMedical ?? this.strictMedical,
      glycemicMode: glycemicMode ?? this.glycemicMode,
      proteinPriority: proteinPriority ?? this.proteinPriority,
      satietyPriority: satietyPriority ?? this.satietyPriority,
      sodiumSensitivity: sodiumSensitivity ?? this.sodiumSensitivity,
      sweetBreakfastPreference:
          sweetBreakfastPreference ?? this.sweetBreakfastPreference,
      recommendationSignals:
          recommendationSignals ?? this.recommendationSignals,
    );
  }
}
