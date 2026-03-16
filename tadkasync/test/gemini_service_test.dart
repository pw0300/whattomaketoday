import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/services/firebase_service.dart';
import 'package:tadkasync/services/gemini_service.dart';

class _FakeFirebaseService implements FirebaseService {
  @override
  Future<User?> ensureSignedIn() async => null;

  @override
  Future<List<Dish>> getCachedDishes(int count, UserProfile profile) async =>
      const <Dish>[];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('dish generation falls back when auth is unavailable', () async {
    final service = GeminiService(_FakeFirebaseService());
    final profile = UserProfile(
      name: 'Fallback Tester',
      allergens: const <Allergen>[],
      allergenNotes: '',
      conditions: const <HealthCondition>[],
      conditionNotes: '',
      cuisines: const <String>['Indian'],
      cuisineNotes: '',
      dietaryPreference: 'Vegetarian',
      customNotes: '',
      dailyTargets: Macros(protein: 90, carbs: 160, fat: 50, calories: 1800),
      isOnboarded: true,
      credits: 10,
      unlockedDishIds: const <String>[],
      mealsPerDay: 2,
      spicePreference: 'Medium',
    );

    final dishes = await service.generateNewDishes(2, profile);

    expect(dishes, isNotEmpty);
    expect(dishes.length, lessThanOrEqualTo(2));
    expect(dishes.any((dish) => dish.id.startsWith('starter-')), isTrue);
  });

  test(
    'fallback generation respects lunch and dinner preference on auth failure',
    () async {
      final service = GeminiService(_FakeFirebaseService());
      final profile = UserProfile(
        name: 'Fallback Tester',
        allergens: const <Allergen>[],
        allergenNotes: '',
        conditions: const <HealthCondition>[HealthCondition.diabetes],
        conditionNotes: '',
        cuisines: const <String>['North Indian'],
        cuisineNotes: '',
        dietaryPreference: 'Vegetarian',
        customNotes: '',
        dailyTargets: Macros(protein: 90, carbs: 160, fat: 50, calories: 1800),
        isOnboarded: true,
        credits: 10,
        unlockedDishIds: const <String>[],
        mealsPerDay: 2,
        spicePreference: 'Medium',
      );

      final dishes = await service.generateNewDishes(5, profile);

      expect(dishes, hasLength(5));
      expect(dishes.any((dish) => dish.type == DishType.breakfast), isFalse);
      expect(
        dishes.where((dish) => dish.cuisine == 'North Indian').length,
        greaterThanOrEqualTo(3),
      );
    },
  );
}
