import 'dart:convert';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/main.dart' as app;
import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/screens/main_screen.dart';
import 'package:tadkasync/services/services.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('mobile dish generation returns dishes and caches when auth is available', (
    tester,
  ) async {
    await _seedOnboardedState();

    app.main();
    await tester.pump();
    await _waitFor(tester, find.byType(MainScreen));

    final context = tester.element(find.byType(MainScreen).first);
    final firebaseService = context.read<FirebaseService>();
    final gemini = context.read<GeminiService>();

    final user = await _ensureAuthenticated(firebaseService);
    final authAvailable = user != null;

    final beforeCount = await _countCachedDishes();

    final uniqueSuffix = DateTime.now().millisecondsSinceEpoch;
    final forcedProfile = UserProfile(
      uid: 'mobile_force_$uniqueSuffix',
      name: 'Mobile Force',
      allergens: const <Allergen>[],
      allergenNotes: '',
      conditions: const <HealthCondition>[],
      conditionNotes: '',
      cuisines: const <String>['Atlantean'],
      cuisineNotes: 'Force generation path',
      dietaryPreference: 'ImpossibleDietMobile',
      customNotes: '',
      dailyTargets: Macros(protein: 120, carbs: 220, fat: 70, calories: 2200),
      isOnboarded: true,
      credits: 10,
      unlockedDishIds: const <String>[],
      mealsPerDay: 2,
    );

    final forcedCacheProbe = await firebaseService.getCachedDishes(
      2,
      forcedProfile,
    );

    final timer = Stopwatch()..start();
    final dishes = await gemini.generateNewDishes(2, forcedProfile);
    timer.stop();

    await tester.pump(const Duration(milliseconds: 300));
    final afterCount = await _countCachedDishes();
    final generatedIds = dishes
        .map((d) => d.id)
        .where((id) => id.isNotEmpty)
        .toSet();
    final persistedIds = authAvailable
        ? await _waitForCachedDishIds(generatedIds)
        : <String>{};
    final netIncrease = (afterCount ?? 0) - (beforeCount ?? 0);

    binding.reportData = <String, dynamic>{
      'mobile_generation': <String, dynamic>{
        'latency_ms': timer.elapsedMilliseconds,
        'auth_uid': user?.uid,
        'auth_available': authAvailable,
        'generated_count': dishes.length,
        'forced_cache_probe_count': forcedCacheProbe.length,
        'generated_ids': generatedIds.toList(),
        'generated_names': dishes.map((d) => d.name).toList(),
        'persisted_ids': persistedIds.toList(),
        'cached_count_before': beforeCount,
        'cached_count_after': afterCount,
        'cached_count_delta': netIncrease,
      },
    };

    expect(dishes.isNotEmpty, isTrue);
    expect(forcedCacheProbe, isEmpty);
    if (authAvailable) {
      expect(persistedIds.length, equals(generatedIds.length));
    } else {
      expect(
        dishes.any((dish) => dish.id.startsWith('starter-')),
        isTrue,
        reason:
            'Unauthenticated Android runs should still show fallback dishes instead of an empty deck.',
      );
    }
    if (authAvailable && beforeCount != null && afterCount != null) {
      expect(afterCount >= beforeCount + generatedIds.length, isTrue);
    }
  });
}

Future<void> _seedOnboardedState() async {
  final prefs = await SharedPreferences.getInstance();
  await prefs.setBool('intro_seen', true);

  final profile = UserProfile(
    name: 'Perf Tester',
    allergens: const <Allergen>[],
    allergenNotes: '',
    conditions: const <HealthCondition>[],
    conditionNotes: '',
    cuisines: const <String>['Indian', 'Italian'],
    cuisineNotes: '',
    dietaryPreference: 'Any',
    customNotes: '',
    dailyTargets: Macros(protein: 120, carbs: 200, fat: 70, calories: 2100),
    isOnboarded: true,
    credits: 10,
    unlockedDishIds: const <String>[],
    mealsPerDay: 2,
  );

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

  await prefs.setString('tadka_profile', jsonEncode(profile.toJson()));
  await prefs.setString('tadka_plan', jsonEncode(plan));
}

Future<int?> _countCachedDishes() async {
  try {
    final snapshot = await FirebaseFirestore.instance
        .collection('cached_dishes')
        .count()
        .get();
    return snapshot.count;
  } catch (_) {
    return null;
  }
}

Future<Set<String>> _waitForCachedDishIds(
  Set<String> dishIds, {
  Duration timeout = const Duration(seconds: 20),
}) async {
  final end = DateTime.now().add(timeout);
  var found = <String>{};
  while (DateTime.now().isBefore(end)) {
    found = await _findCachedDishIds(dishIds);
    if (found.length == dishIds.length) {
      return found;
    }
    await Future<void>.delayed(const Duration(milliseconds: 500));
  }
  return found;
}

Future<Set<String>> _findCachedDishIds(Set<String> dishIds) async {
  if (dishIds.isEmpty) return <String>{};
  final snapshot = await FirebaseFirestore.instance
      .collection('cached_dishes')
      .where('id', whereIn: dishIds.toList())
      .get();
  return snapshot.docs
      .map((doc) => (doc.data()['id'] ?? '').toString())
      .where(dishIds.contains)
      .toSet();
}

Future<void> _waitFor(
  WidgetTester tester,
  Finder finder, {
  Duration timeout = const Duration(seconds: 35),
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

Future<User?> _ensureAuthenticated(FirebaseService firebaseService) async {
  const customToken = String.fromEnvironment('TEST_CUSTOM_TOKEN');
  if (customToken.isNotEmpty) {
    try {
      final credential = await FirebaseAuth.instance.signInWithCustomToken(
        customToken,
      );
      if (credential.user != null) {
        return credential.user;
      }
    } catch (_) {
      // Fall back to app auth flow if custom token fails.
    }
  }

  return firebaseService.ensureSignedIn();
}
