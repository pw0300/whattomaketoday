// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'user_profile.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

UserProfile _$UserProfileFromJson(Map<String, dynamic> json) => UserProfile(
  uid: json['uid'] as String?,
  name: json['name'] as String,
  allergens: (json['allergens'] as List<dynamic>)
      .map((e) => $enumDecode(_$AllergenEnumMap, e))
      .toList(),
  allergenNotes: json['allergenNotes'] as String,
  conditions: (json['conditions'] as List<dynamic>)
      .map((e) => $enumDecode(_$HealthConditionEnumMap, e))
      .toList(),
  conditionNotes: json['conditionNotes'] as String,
  healthReportSummary: json['healthReportSummary'] as String?,
  cuisines: (json['cuisines'] as List<dynamic>).map((e) => e as String).toList(),
  cuisineNotes: json['cuisineNotes'] as String,
  dietaryPreference: json['dietaryPreference'] as String,
  customNotes: json['customNotes'] as String,
  biometrics: json['biometrics'] == null
      ? null
      : Biometrics.fromJson(json['biometrics'] as Map<String, dynamic>),
  dailyTargets: Macros.fromJson(json['dailyTargets'] as Map<String, dynamic>),
  isOnboarded: json['isOnboarded'] as bool,
  credits: (json['credits'] as num).toInt(),
  unlockedDishIds: (json['unlockedDishIds'] as List<dynamic>)
      .map((e) => e as String)
      .toList(),
  spicePreference: json['spicePreference'] as String?,
  mealsPerDay: (json['mealsPerDay'] as num?)?.toInt(),
  likedDishes: (json['likedDishes'] as List<dynamic>?)
      ?.map((e) => e as String)
      .toList(),
  dislikedDishes: (json['dislikedDishes'] as List<dynamic>?)
      ?.map((e) => e as String)
      .toList(),
  adaptiveMacros: json['adaptiveMacros'] as bool?,
  strictMedical: json['strictMedical'] as bool?,
  glycemicMode: json['glycemicMode'] as String?,
  proteinPriority: json['proteinPriority'] as String?,
  satietyPriority: json['satietyPriority'] as String?,
  sodiumSensitivity: json['sodiumSensitivity'] as String?,
  sweetBreakfastPreference: json['sweetBreakfastPreference'] as String?,
  recommendationSignals: json['recommendationSignals'] == null
      ? null
      : RecommendationSignals.fromJson(
          json['recommendationSignals'] as Map<String, dynamic>,
        ),
);

Map<String, dynamic> _$UserProfileToJson(UserProfile instance) => <String, dynamic>{
  'uid': instance.uid,
  'name': instance.name,
  'allergens': instance.allergens.map((e) => _$AllergenEnumMap[e]!).toList(),
  'allergenNotes': instance.allergenNotes,
  'conditions': instance.conditions
      .map((e) => _$HealthConditionEnumMap[e]!)
      .toList(),
  'conditionNotes': instance.conditionNotes,
  'healthReportSummary': instance.healthReportSummary,
  'cuisines': instance.cuisines,
  'cuisineNotes': instance.cuisineNotes,
  'dietaryPreference': instance.dietaryPreference,
  'customNotes': instance.customNotes,
  'biometrics': instance.biometrics,
  'dailyTargets': instance.dailyTargets,
  'isOnboarded': instance.isOnboarded,
  'credits': instance.credits,
  'unlockedDishIds': instance.unlockedDishIds,
  'spicePreference': instance.spicePreference,
  'mealsPerDay': instance.mealsPerDay,
  'likedDishes': instance.likedDishes,
  'dislikedDishes': instance.dislikedDishes,
  'adaptiveMacros': instance.adaptiveMacros,
  'strictMedical': instance.strictMedical,
  'glycemicMode': instance.glycemicMode,
  'proteinPriority': instance.proteinPriority,
  'satietyPriority': instance.satietyPriority,
  'sodiumSensitivity': instance.sodiumSensitivity,
  'sweetBreakfastPreference': instance.sweetBreakfastPreference,
  'recommendationSignals': instance.recommendationSignals?.toJson(),
};

const _$AllergenEnumMap = {
  Allergen.gluten: 'Gluten',
  Allergen.dairy: 'Dairy',
  Allergen.nuts: 'Nuts',
  Allergen.shellfish: 'Shellfish',
  Allergen.eggs: 'Eggs',
  Allergen.soy: 'Soy',
};

const _$HealthConditionEnumMap = {
  HealthCondition.none: 'None',
  HealthCondition.diabetes: 'Diabetes',
  HealthCondition.hypertension: 'Hypertension',
  HealthCondition.pcos: 'PCOS',
};
