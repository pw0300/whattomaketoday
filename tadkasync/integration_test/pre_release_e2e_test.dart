import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/main.dart' as app;
import 'package:tadkasync/screens/main_screen.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Pre-Release E2E: edge cases, unauth fallback, and rapid interaction', (
    tester,
  ) async {
    // 1. Clean state simulation
    await _clearAppState();

    final timings = <String, int>{};
    final totalTimer = Stopwatch()..start();

    app.main();
    await tester.pump();

    // 2. Intro or direct onboarding
    final firstScreen = await _waitForAny(tester, [
      find.text('The Sous-Chef'),
      find.text('WHAT SHOULD I CALL YOU?'),
    ], timeout: const Duration(seconds: 35));
    if (firstScreen == null) {
      fail('Neither intro walkthrough nor onboarding name screen appeared.');
    }
    if (find.text('The Sous-Chef').evaluate().isNotEmpty) {
      await _tapText(tester, 'Continue');
      await _tapText(tester, 'Continue');
      await _tapText(tester, 'Enter Kitchen');
      await _waitFor(tester, find.text('WHAT SHOULD I CALL YOU?'));
    }

    // 3. Name Entry - Edge Case: Extremely Long Name
    const extremelyLongName =
        'The Most Glorious and Exalted Chef of the Seven Realms Who Demands Perfection in Every Single Dish We Cook Today Without Exception';
    await tester.enterText(find.byType(TextField).first, extremelyLongName);
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pump(const Duration(milliseconds: 500));
    await _tapText(tester, 'CONTINUE');

    // 3. Advance through shorter onboarding simulating rapid input
    await _advanceToConsentStep(tester);

    // 4. Consent & Generate (Unauth Fallback boundary)
    final consentFinder = find
        .text('I accept Terms and Privacy Policy')
        .hitTestable();
    await _waitFor(tester, consentFinder);
    await tester.ensureVisible(consentFinder.first);
    await tester.tap(consentFinder.first, warnIfMissed: false);
    await tester.pump(const Duration(milliseconds: 300));

    final generateFinder = find.widgetWithText(ElevatedButton, 'BUILD MY WEEK');
    await tester.ensureVisible(generateFinder);
    await tester.tap(generateFinder);
    await tester.pump(const Duration(milliseconds: 300));

    // Wait for the app to eventually hit main screen.
    // Without auth/app check, the vectorSearch might fail and fallback to starters.
    // Give it ample time (up to 45 seconds).
    final genTimer = Stopwatch()..start();
    await _waitFor(
      tester,
      find.byType(MainScreen),
      timeout: const Duration(seconds: 45),
    );
    timings['unauth_gen_fallback_ms'] = genTimer.elapsedMilliseconds;

    // Generated menu should already seed a usable weekly plan.
    await _openTab(
      tester,
      'Plan',
      find.text('Meal Planner').hitTestable(),
    );
    expect(find.text('Tap to add').evaluate().length, lessThan(14));

    // 5. Discover Tab - Rapid Swiping Edge Case
    await _openTab(
      tester,
      'Discover',
      find.byType(Dismissible),
      timeout: const Duration(seconds: 15),
    );

    // Dismiss Swipe Tutorial which explicitly blocks user interactions!
    final gotItFinder = find.text('GOT IT');
    if (gotItFinder.evaluate().isNotEmpty) {
      await tester.tap(gotItFinder.first);
      await tester.pumpAndSettle(const Duration(milliseconds: 600));
    }

    // Simulate an impatient user swiping quickly left and right
    final swipeTimer = Stopwatch()..start();
    for (int i = 0; i < 3; i++) {
      final cards = find.byType(Dismissible).evaluate();
      if (cards.isEmpty) break;

      // Alternate left/right fast swipes with HUGE offset to ensure Dismissible threshold
      final offset = i % 2 == 0
          ? const Offset(600, 0) // approve
          : const Offset(-600, 0); // reject

      await tester.drag(find.byType(Dismissible).first, offset);
      await tester.pumpAndSettle(
        const Duration(milliseconds: 200),
      ); // Settle animation so onDismissed fires!
    }
    timings['rapid_swipes_ms'] = swipeTimer.elapsedMilliseconds;

    // 6. Meal Planner - Valid Auto-Fill
    await _openTab(
      tester,
      'Plan',
      find.text('Meal Planner').hitTestable(),
    );
    await _waitUntilGone(
      tester,
      find.textContaining('Offline/local mode:'),
      timeout: const Duration(seconds: 6),
    );
    final autoFillFinder = find
        .byTooltip('Auto-fill empty slots')
        .hitTestable();
    await _waitFor(tester, autoFillFinder);
    await tester.tap(autoFillFinder.first, warnIfMissed: false);
    await tester.pumpAndSettle(const Duration(milliseconds: 500));
    expect(find.text('Tap to add'), findsNothing);

    // 7. Shopping List - Data Propagation
    await _openTab(
      tester,
      'Shop',
      find.text('Shopping List').hitTestable(),
    );
    await _pumpFor(tester, const Duration(milliseconds: 500));
    expect(find.text('Your list is empty'), findsNothing);

    // 8. Profile - Edge Case Modification
    await _openTab(
      tester,
      'Profile',
      find.text('MY PROFILE').hitTestable(),
    );

    final saveFinder = find
        .widgetWithText(ElevatedButton, 'SAVE')
        .hitTestable();
    await _waitUntilGone(
      tester,
      find.textContaining('Offline/local mode:'),
      timeout: const Duration(seconds: 6),
    );
    await _waitFor(tester, saveFinder);
    await tester.ensureVisible(saveFinder.first);
    await tester.tap(saveFinder.first, warnIfMissed: false);
    await _pumpFor(tester, const Duration(seconds: 2));
    expect(find.text('MY PROFILE'), findsOneWidget);

    timings['total_e2e_runtime_ms'] = totalTimer.elapsedMilliseconds;

    debugPrint('[PRE_RELEASE_E2E] Timings: $timings');
    binding.reportData = <String, dynamic>{'pre_release_e2e': timings};
  });
}

Future<void> _clearAppState() async {
  final prefs = await SharedPreferences.getInstance();
  await prefs.clear();

  const secureStorage = FlutterSecureStorage();
  try {
    await secureStorage.deleteAll();
  } catch (_) {
    await secureStorage.delete(key: 'tadka_profile');
    await secureStorage.delete(key: 'tadka_reminders');
  }
}

Future<void> _advanceToConsentStep(WidgetTester tester) async {
  const maxTransitions = 15;
  for (var i = 0; i < maxTransitions; i++) {
    if (find
        .widgetWithText(ElevatedButton, 'BUILD MY WEEK')
        .evaluate()
        .isNotEmpty) {
      return;
    }

    final continueButton = find
        .widgetWithText(ElevatedButton, 'CONTINUE')
        .hitTestable();

    final nextButton = await _waitForAny(
      tester,
      [continueButton],
      timeout: const Duration(seconds: 4),
    );

    if (nextButton == null) {
      fail('Stuck in onboarding transition. No advancement buttons found.');
    }

    await tester.tap(nextButton.first, warnIfMissed: false);
    await _pumpFor(tester, const Duration(milliseconds: 800));
  }
  fail('Exceeded max onboarding screens while looking for Consent screen.');
}

Future<void> _tapText(WidgetTester tester, String text) async {
  final finder = find.text(text).hitTestable();
  await _waitFor(tester, finder);
  await tester.ensureVisible(finder.first);
  await tester.tap(finder.first, warnIfMissed: false);
  await _pumpFor(tester, const Duration(milliseconds: 600));
}

Future<void> _openTab(
  WidgetTester tester,
  String label,
  Finder visibleFinder, {
  Duration timeout = const Duration(seconds: 10),
}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    if (visibleFinder.evaluate().isNotEmpty) {
      return;
    }
    final visibleLabel = find.text(label).hitTestable();
    if (visibleLabel.evaluate().isNotEmpty) {
      await tester.tap(visibleLabel.first, warnIfMissed: false);
      await _pumpFor(tester, const Duration(milliseconds: 600));
      if (visibleFinder.evaluate().isNotEmpty) {
        return;
      }
    } else {
      await tester.pump(const Duration(milliseconds: 100));
    }
  }
  fail('Timed out opening tab $label');
}

Future<Finder?> _waitForAny(
  WidgetTester tester,
  List<Finder> finders, {
  Duration timeout = const Duration(seconds: 4),
}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
    for (final finder in finders) {
      if (finder.evaluate().isNotEmpty) {
        return finder;
      }
    }
  }
  return null;
}

Future<void> _waitUntilGone(
  WidgetTester tester,
  Finder finder, {
  Duration timeout = const Duration(seconds: 4),
}) async {
  final end = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
    if (finder.evaluate().isEmpty) {
      return;
    }
  }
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

Future<void> _pumpFor(WidgetTester tester, Duration duration) async {
  final end = DateTime.now().add(duration);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 16));
  }
}


