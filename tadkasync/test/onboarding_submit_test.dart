import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/screens/onboarding_screen.dart';
import 'package:tadkasync/services/analytics_service.dart';
import 'package:tadkasync/services/consent_service.dart';
import 'package:tadkasync/services/firebase_service.dart';
import 'package:tadkasync/services/local_store.dart';
import 'package:tadkasync/services/sync_outbox_service.dart';
import 'package:tadkasync/state/app_state.dart';
import 'package:tadkasync/models/models.dart';

class _MemorySecureStore implements SecureKeyValueStore {
  final Map<String, String?> _store = <String, String?>{};

  @override
  Future<void> write({required String key, required String? value}) async {
    _store[key] = value;
  }

  @override
  Future<String?> read({required String key}) async => _store[key];

  @override
  Future<void> delete({required String key}) async {
    _store.remove(key);
  }
}

class _FakeAppState extends AppState {
  final Completer<void> _profileWriteGate = Completer<void>();
  int setProfileCalls = 0;

  _FakeAppState(super.store);

  @override
  Future<void> setProfile(UserProfile updated) async {
    setProfileCalls += 1;
    await _profileWriteGate.future;
  }
}

class _FakeFirebaseService implements FirebaseService {
  @override
  User? get currentUser => null;

  @override
  Future<User?> ensureSignedIn() async => null;

  @override
  Future<User?> signInAnonymously() async => null;

  @override
  Future<void> syncStateToCloud(
    String uid,
    Map<String, dynamic> appState,
  ) async {}

  @override
  Future<bool> syncConsentToCloudWithResult(
    String uid,
    Map<String, dynamic> consent,
  ) async => true;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeAnalyticsService implements AnalyticsService {
  @override
  Future<void> logEvent(String name, {Map<String, Object>? parameters}) async {}

  @override
  Future<void> logScreenView(String screenName, {String? screenClass}) async {}

  @override
  Future<void> setUserProperties(Map<String, String> properties) async {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _advanceToConsentStep(WidgetTester tester) async {
  const maxTransitions = 12;
  for (var i = 0; i < maxTransitions; i++) {
    if (find
        .widgetWithText(ElevatedButton, 'GENERATE MENU')
        .evaluate()
        .isNotEmpty) {
      return;
    }

    final letsCookButton = find.widgetWithText(
      ElevatedButton,
      "LET'S GET COOKING",
    );
    final enterKitchenButton = find.widgetWithText(
      ElevatedButton,
      'ENTER KITCHEN',
    );
    final continueButton = find.widgetWithText(ElevatedButton, 'CONTINUE');
    final almostDoneButton = find.widgetWithText(ElevatedButton, 'ALMOST DONE');

    if (letsCookButton.evaluate().isNotEmpty) {
      await tester.tap(letsCookButton.first);
    } else if (enterKitchenButton.evaluate().isNotEmpty) {
      await tester.tap(enterKitchenButton.first);
    } else if (continueButton.evaluate().isNotEmpty) {
      await tester.tap(continueButton.first);
    } else if (almostDoneButton.evaluate().isNotEmpty) {
      await tester.tap(almostDoneButton.first);
    } else if (find.byType(ElevatedButton).evaluate().isNotEmpty) {
      await tester.tap(find.byType(ElevatedButton).first);
    } else {
      fail('Could not find a transition button while advancing onboarding.');
    }

    await tester.pumpAndSettle();
  }

  fail('Did not reach consent step in onboarding.');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets(
    'onboarding submit button disables while submitting and prevents double-submit',
    (tester) async {
      final prefs = await SharedPreferences.getInstance();
      final localStore = LocalStore(prefs, _MemorySecureStore());
      final appState = _FakeAppState(localStore);
      final firebase = _FakeFirebaseService();
      final consentService = ConsentService(firebase);
      final outbox = SyncOutboxService(localStore, firebase);

      await tester.pumpWidget(
        MultiProvider(
          providers: [
            ChangeNotifierProvider<AppState>.value(value: appState),
            Provider<FirebaseService>.value(value: firebase),
            Provider<ConsentService>.value(value: consentService),
            Provider<SyncOutboxService>.value(value: outbox),
            Provider<AnalyticsService>.value(value: _FakeAnalyticsService()),
          ],
          child: const MaterialApp(home: OnboardingScreen()),
        ),
      );

      // Splash auto-advances after 2 seconds.
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField).first, 'Tester');
      await tester.tap(
        find.widgetWithText(ElevatedButton, "LET'S GET COOKING"),
      );
      await tester.pumpAndSettle();

      await _advanceToConsentStep(tester);

      final generateFinder = find.widgetWithText(
        ElevatedButton,
        'GENERATE MENU',
      );
      expect(generateFinder, findsOneWidget);
      expect(tester.widget<ElevatedButton>(generateFinder).onPressed, isNull);

      final checkboxFinder = find.byType(Checkbox).first;
      await tester.ensureVisible(checkboxFinder);
      await tester.tap(checkboxFinder);
      await tester.pump();
      expect(
        tester.widget<ElevatedButton>(generateFinder).onPressed,
        isNotNull,
      );

      await tester.tap(generateFinder);
      await tester.tap(generateFinder);
      await tester.pump();

      expect(appState.setProfileCalls, 1);
      expect(find.text('SETTING UP...'), findsOneWidget);
    },
  );
}
