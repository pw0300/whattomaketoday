import 'package:flutter_test/flutter_test.dart';
import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/services/health_condition_plan_service.dart';

UserProfile _profile({
  List<HealthCondition> conditions = const <HealthCondition>[],
  bool strictMedical = false,
  String? glycemicMode,
  String? proteinPriority,
  String? satietyPriority,
  String? sodiumSensitivity,
  String? sweetBreakfastPreference,
}) {
  return UserProfile(
    name: 'Tester',
    allergens: const <Allergen>[],
    allergenNotes: '',
    conditions: conditions,
    conditionNotes: '',
    cuisines: const <String>['North Indian'],
    cuisineNotes: '',
    dietaryPreference: 'Vegetarian',
    customNotes: '',
    strictMedical: strictMedical,
    glycemicMode: glycemicMode,
    proteinPriority: proteinPriority,
    satietyPriority: satietyPriority,
    sodiumSensitivity: sodiumSensitivity,
    sweetBreakfastPreference: sweetBreakfastPreference,
    dailyTargets: Macros(protein: 90, carbs: 140, fat: 45, calories: 1700),
    isOnboarded: true,
    credits: 0,
    unlockedDishIds: const <String>[],
  );
}

void main() {
  test('prunePreferences clears diabetes and pcos settings when only hypertension remains', () {
    final pruned = HealthConditionPlanService.prunePreferences(
      _profile(
        conditions: const <HealthCondition>[HealthCondition.hypertension],
        strictMedical: true,
        glycemicMode: 'Tighter Control',
        proteinPriority: 'High',
        satietyPriority: 'High',
        sodiumSensitivity: 'Low Sodium',
        sweetBreakfastPreference: 'Reduce',
      ),
    );

    expect(pruned.strictMedical, isTrue);
    expect(pruned.sodiumSensitivity, 'Low Sodium');
    expect(pruned.glycemicMode, isNull);
    expect(pruned.proteinPriority, isNull);
    expect(pruned.satietyPriority, isNull);
    expect(pruned.sweetBreakfastPreference, isNull);
  });

  test('prunePreferences disables strict medical when no conditions remain', () {
    final pruned = HealthConditionPlanService.prunePreferences(
      _profile(
        conditions: const <HealthCondition>[],
        strictMedical: true,
        sodiumSensitivity: 'Low Sodium',
      ),
    );

    expect(pruned.strictMedical, isFalse);
    expect(pruned.sodiumSensitivity, isNull);
  });
}
