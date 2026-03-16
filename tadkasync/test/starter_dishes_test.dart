import 'package:flutter_test/flutter_test.dart';
import 'package:tadkasync/data/starter_dishes.dart';
import 'package:tadkasync/models/models.dart';

void main() {
  UserProfile makeProfile({
    required String dietaryPreference,
    List<Allergen> allergens = const [],
    int? mealsPerDay,
    List<HealthCondition> conditions = const [],
  }) {
    return UserProfile(
      name: 'Tester',
      allergens: allergens,
      allergenNotes: '',
      conditions: conditions,
      conditionNotes: '',
      cuisines: const ['North Indian'],
      cuisineNotes: '',
      dietaryPreference: dietaryPreference,
      customNotes: '',
      dailyTargets: Macros(protein: 90, carbs: 130, fat: 45, calories: 1650),
      isOnboarded: true,
      credits: 0,
      unlockedDishIds: const [],
      mealsPerDay: mealsPerDay,
      spicePreference: 'Medium',
    );
  }

  test('vegetarian fallback excludes non-veg dishes', () {
    final dishes = buildStarterFallbackDishes(
      makeProfile(dietaryPreference: 'Vegetarian'),
      6,
    );
    expect(
      dishes.any(
        (dish) => dish.tags.any((tag) => tag.toLowerCase() == 'non-veg'),
      ),
      isFalse,
    );
  });

  test('fallback respects allergen exclusions', () {
    final dishes = buildStarterFallbackDishes(
      makeProfile(dietaryPreference: 'Any', allergens: const [Allergen.dairy]),
      8,
    );
    expect(
      dishes.any((dish) => dish.allergens.contains(Allergen.dairy)),
      isFalse,
    );
  });

  test(
    'two-meal fallback excludes breakfast when enough lunch and dinner dishes exist',
    () {
      final dishes = buildStarterFallbackDishes(
        makeProfile(dietaryPreference: 'Vegetarian', mealsPerDay: 2),
        5,
      );

      expect(dishes.length, 5);
      expect(dishes.any((dish) => dish.type == DishType.breakfast), isFalse);
    },
  );

  test('fallback prioritizes preferred cuisine matches first', () {
    final dishes = buildStarterFallbackDishes(
      makeProfile(
        dietaryPreference: 'Vegetarian',
        mealsPerDay: 2,
        conditions: const [HealthCondition.diabetes],
      ),
      4,
    );

    expect(dishes.length, 4);
    expect(dishes.first.cuisine, 'North Indian');
    expect(
      dishes.where((dish) => dish.cuisine == 'North Indian').length,
      greaterThanOrEqualTo(3),
    );
  });
}
