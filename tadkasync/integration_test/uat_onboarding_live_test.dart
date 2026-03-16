import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/main.dart' as app;
import 'package:tadkasync/screens/main_screen.dart';

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('first launch onboarding reaches planner-first main screen', (
    tester,
  ) async {
    await _clearAppState();

    final timings = <String, int>{};
    final totalTimer = Stopwatch()..start();

    app.main();
    await tester.pump();

    final firstScreen = await _waitForAny(
      tester,
      [
        find.text('The Sous-Chef'),
        find.text('WHAT SHOULD I CALL YOU?'),
      ],
      timeout: const Duration(seconds: 35),
    );
    if (firstScreen == null) {
      fail('Neither intro walkthrough nor onboarding name screen appeared.');
    }
    timings['launch_to_name_ms'] = totalTimer.elapsedMilliseconds;

    if (find.text('The Sous-Chef').evaluate().isNotEmpty) {
      await _tapText(tester, 'Continue');
      await _tapText(tester, 'Continue');
      await _tapText(tester, 'Enter Kitchen');
      await _waitFor(
        tester,
        find.text('WHAT SHOULD I CALL YOU?'),
        timeout: const Duration(seconds: 25),
      );
    }

    final nameScreenTimer = Stopwatch()..start();
    await tester.enterText(find.byType(TextField).first, 'Live UAT Chef');
    await _tapText(tester, 'CONTINUE');
    timings['name_submit_ms'] = nameScreenTimer.elapsedMilliseconds;

    final consentTimer = Stopwatch()..start();
    await _advanceToConsentStep(tester);
    timings['name_to_consent_ms'] = consentTimer.elapsedMilliseconds;

    await tester.ensureVisible(find.text('I accept Terms and Privacy Policy'));
    expect(find.textContaining('LEGAL VERSION'), findsOneWidget);
    expect(find.text('I accept Terms and Privacy Policy'), findsOneWidget);

    final generateFinder = find.widgetWithText(
      ElevatedButton,
      'BUILD MY WEEK',
    );
    expect(generateFinder, findsOneWidget);
    expect(tester.widget<ElevatedButton>(generateFinder).onPressed, isNull);

    final checkboxFinder = find.byType(Checkbox).first;
    await tester.ensureVisible(checkboxFinder);
    await tester.tap(checkboxFinder);
    await tester.pump(const Duration(milliseconds: 300));
    expect(tester.widget<ElevatedButton>(generateFinder).onPressed, isNotNull);

    final submitTimer = Stopwatch()..start();
    await tester.ensureVisible(generateFinder);
    await tester.tap(generateFinder);
    await tester.pump(const Duration(milliseconds: 300));
    await _waitFor(
      tester,
      find.byType(MainScreen),
      timeout: const Duration(seconds: 45),
    );
    timings['submit_to_main_ms'] = submitTimer.elapsedMilliseconds;
    timings['total_to_main_ms'] = totalTimer.elapsedMilliseconds;

    binding.reportData = <String, dynamic>{'uat_onboarding': timings};
    debugPrint('[UAT_ONBOARDING] $timings');

    expect(find.text('Meal Planner'), findsOneWidget);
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
  const maxTransitions = 12;
  for (var i = 0; i < maxTransitions; i++) {
    if (find.widgetWithText(ElevatedButton, 'BUILD MY WEEK').evaluate().isNotEmpty) {
      return;
    }

    final continueButton = find.widgetWithText(
      ElevatedButton,
      'CONTINUE',
    ).hitTestable();

    final nextButton = await _waitForAny(
      tester,
      [continueButton],
      timeout: const Duration(seconds: 4),
    );
    if (nextButton == null) {
      fail('Could not find a transition button while advancing onboarding.');
    }

    await tester.tap(nextButton.first, warnIfMissed: false);
    await _pumpFor(tester, const Duration(milliseconds: 900));
  }

  fail('Did not reach consent step in onboarding.');
}

Future<void> _tapText(WidgetTester tester, String text) async {
  final finder = find.text(text).hitTestable();
  await _waitFor(tester, finder);
  await _tapFinder(tester, finder);
  await _pumpFor(tester, const Duration(milliseconds: 700));
}

Future<void> _tapFinder(WidgetTester tester, Finder finder) async {
  final target = finder.hitTestable();
  await _waitFor(tester, target);
  await tester.ensureVisible(target.first);
  await tester.tap(target.first, warnIfMissed: false);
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







