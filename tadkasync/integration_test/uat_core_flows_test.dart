import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/main.dart' as app;
import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/screens/main_screen.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('seeded user can complete core flows across tabs', (tester) async {
    await _seedOnboardedState();

    final timings = <String, int>{};
    final totalTimer = Stopwatch()..start();

    app.main();
    await tester.pump();

    await _waitFor(
      tester,
      find.byType(MainScreen),
      timeout: const Duration(seconds: 35),
    );
    timings['launch_to_main_ms'] = totalTimer.elapsedMilliseconds;

    await _waitFor(
      tester,
      find.byType(Dismissible),
      timeout: const Duration(seconds: 20),
    );
    timings['launch_to_discover_deck_ms'] = totalTimer.elapsedMilliseconds;

    final swipeTimer = Stopwatch()..start();
    await tester.drag(find.byType(Dismissible).first, const Offset(360, 0));
    await _pumpFor(tester, const Duration(milliseconds: 700));
    timings['discover_swipe_ms'] = swipeTimer.elapsedMilliseconds;

    final planTimer = Stopwatch()..start();
    await _tapNavLabel(tester, 'Plan');
    await _waitFor(tester, find.text('Meal Planner'));
    timings['nav_to_plan_ms'] = planTimer.elapsedMilliseconds;

    final autoFillTimer = Stopwatch()..start();
    await tester.tap(find.byTooltip('Auto-fill empty slots').first);
    await tester.pump(const Duration(milliseconds: 300));
    await _waitUntil(
      tester,
      () => find.text('Tap to add').evaluate().length < 14,
    );
    timings['plan_autofill_ms'] = autoFillTimer.elapsedMilliseconds;

    final shopTimer = Stopwatch()..start();
    await _tapNavLabel(tester, 'Shop');
    await _waitFor(tester, find.text('Shopping List'));
    await _waitFor(tester, find.text('Greek Yogurt'));
    timings['nav_to_shop_ms'] = shopTimer.elapsedMilliseconds;

    final pantryTimer = Stopwatch()..start();
    await _tapNavLabel(tester, 'Pantry');
    await _waitFor(tester, find.text('My Pantry'));
    await _waitFor(tester, find.text('Spinach'));
    timings['nav_to_pantry_ms'] = pantryTimer.elapsedMilliseconds;

    final profileTimer = Stopwatch()..start();
    await _tapNavLabel(tester, 'Profile');
    await _waitFor(tester, find.text('MY PROFILE'));
    timings['nav_to_profile_ms'] = profileTimer.elapsedMilliseconds;

    final saveTimer = Stopwatch()..start();
    final saveFinder = find.text('SAVE');
    await tester.ensureVisible(saveFinder.first);
    await tester.tap(saveFinder.first);
    await tester.pump(const Duration(milliseconds: 300));
    await _waitFor(tester, find.text('Profile saved'));
    timings['profile_save_ms'] = saveTimer.elapsedMilliseconds;

    final remindersTimer = Stopwatch()..start();
    final remindersFinder = find.text('Reminders');
    await tester.ensureVisible(remindersFinder.first);
    await tester.tap(remindersFinder.first);
    await tester.pump(const Duration(milliseconds: 300));
    await _waitFor(tester, find.text('Meal reminders'));
    timings['profile_to_reminders_ms'] = remindersTimer.elapsedMilliseconds;
    timings['total_runtime_ms'] = totalTimer.elapsedMilliseconds;

    binding.reportData = <String, dynamic>{'uat_core_flows': timings};
    debugPrint('[UAT_CORE_FLOWS] $timings');

    expect(find.text('Pantry expiry alerts'), findsOneWidget);
    expect(find.text('Defrost reminders'), findsOneWidget);
  });
}

Future<void> _seedOnboardedState() async {
  final prefs = await SharedPreferences.getInstance();
  await prefs.clear();

  const secureStorage = FlutterSecureStorage();
  try {
    await secureStorage.deleteAll();
  } catch (_) {
    await secureStorage.delete(key: 'tadka_profile');
    await secureStorage.delete(key: 'tadka_reminders');
  }

  final profile = UserProfile(
    name: 'Core Flow Chef',
    allergens: const <Allergen>[],
    allergenNotes: '',
    conditions: const <HealthCondition>[],
    conditionNotes: '',
    cuisines: const <String>['Indian', 'Italian'],
    cuisineNotes: 'Spice: Medium',
    dietaryPreference: 'Any',
    customNotes: 'Prepared for emulator UAT.',
    dailyTargets: Macros(protein: 120, carbs: 200, fat: 70, calories: 2100),
    isOnboarded: true,
    credits: 10,
    unlockedDishIds: const <String>[],
    mealsPerDay: 2,
  );

  final approvedDishes = <Dish>[
    _sampleDish(
      id: 'uat-dish-1',
      name: 'Palak Paneer Bowl',
      cuisine: 'Indian',
      type: DishType.lunch,
    ),
    _sampleDish(
      id: 'uat-dish-2',
      name: 'Lemon Rice Plate',
      cuisine: 'Indian',
      type: DishType.dinner,
    ),
    _sampleDish(
      id: 'uat-dish-3',
      name: 'Pasta Primavera',
      cuisine: 'Italian',
      type: DishType.lunch,
    ),
  ];

  final shopping = <ShoppingItem>[
    ShoppingItem(
      id: 'shop-1',
      name: 'Greek Yogurt',
      category: IngredientCategory.dairy,
    ),
    ShoppingItem(
      id: 'shop-2',
      name: 'Tomatoes',
      category: IngredientCategory.produce,
    ),
  ];

  final pantry = <PantryItem>[
    PantryItem(
      id: 'pantry-1',
      name: 'Spinach',
      category: 'Produce',
      quantity: '1 bunch',
      expiryDate: DateTime.now().add(const Duration(days: 3)),
    ),
    PantryItem(
      id: 'pantry-2',
      name: 'Basmati Rice',
      category: 'Grains',
      quantity: '2 kg',
    ),
  ];

  const days = <String>[
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];
  final plan = days
      .map((day) => DayPlan(day: day, lunch: null, dinner: null).toJson())
      .toList();

  final consent = <String, dynamic>{
    'aiProcessing': false,
    'cloudSync': false,
    'acceptedLegalVersion': '2026-02-04',
    'termsAcceptedAt': DateTime.now().millisecondsSinceEpoch,
    'privacyAcceptedAt': DateTime.now().millisecondsSinceEpoch,
    'acceptedAt': DateTime.now().millisecondsSinceEpoch,
    'source': 'android',
    'disclosureVersion': '2026-02-04',
  };

  await prefs.setBool('intro_seen', true);
  await prefs.setBool('swipe_tutorial_seen', true);
  await prefs.setString('tadka_profile', jsonEncode(profile.toJson()));
  await prefs.setString('tadka_plan', jsonEncode(plan));
  await prefs.setString(
    'tadka_approved_dishes',
    jsonEncode(approvedDishes.map((dish) => dish.toJson()).toList()),
  );
  await prefs.setString(
    'tadka_shopping',
    jsonEncode(shopping.map((item) => item.toJson()).toList()),
  );
  await prefs.setString(
    'tadka_pantry',
    jsonEncode(pantry.map((item) => item.toJson()).toList()),
  );
  await prefs.setString('tadka_consent', jsonEncode(consent));
}

Dish _sampleDish({
  required String id,
  required String name,
  required String cuisine,
  required DishType type,
}) {
  return Dish(
    id: id,
    name: name,
    localName: name,
    description: '$name for emulator UAT coverage.',
    primaryIngredient: 'Vegetables',
    cuisine: cuisine,
    type: type,
    image: 'https://picsum.photos/seed/$id/400/400',
    macros: Macros(protein: 20, carbs: 45, fat: 12, calories: 360),
    ingredients: const <Ingredient>[],
    instructions: const <String>['Cook', 'Serve'],
    tags: const <String>['vegetarian', 'balanced'],
    healthTags: const <String>['Balanced'],
    chefAdvice: 'Serve warm.',
    allergens: const <Allergen>[],
    isStaple: false,
  );
}

Future<void> _tapNavLabel(WidgetTester tester, String label) async {
  await _waitFor(tester, find.text(label));
  await tester.tap(find.text(label).last);
  await _pumpFor(tester, const Duration(milliseconds: 600));
}

Future<void> _waitFor(
  WidgetTester tester,
  Finder finder, {
  Duration timeout = const Duration(seconds: 20),
}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
    if (finder.evaluate().isNotEmpty) {
      return;
    }
  }
  fail('Timed out waiting for $finder');
}

Future<void> _waitUntil(
  WidgetTester tester,
  bool Function() predicate, {
  Duration timeout = const Duration(seconds: 20),
}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
    if (predicate()) {
      return;
    }
  }
  fail('Timed out waiting for condition');
}

Future<void> _pumpFor(WidgetTester tester, Duration duration) async {
  final end = DateTime.now().add(duration);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
  }
}






