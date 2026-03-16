import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tadkasync/config/legal.dart';
import 'package:tadkasync/services/consent_service.dart';
import 'package:tadkasync/services/firebase_service.dart';

class _FakeUser implements User {
  final String _uid;

  _FakeUser(this._uid);

  @override
  String get uid => _uid;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeFirebaseService implements FirebaseService {
  User? user;
  bool throwOnEnsureSignedIn = false;
  bool throwOnConsentSync = false;
  int consentSyncCalls = 0;

  @override
  User? get currentUser => user;

  @override
  Future<User?> ensureSignedIn() async {
    if (throwOnEnsureSignedIn) {
      throw TimeoutException('auth unavailable');
    }
    return user;
  }

  @override
  Future<bool> syncConsentToCloudWithResult(
    String uid,
    Map<String, dynamic> consent,
  ) async {
    consentSyncCalls += 1;
    if (throwOnConsentSync) {
      throw StateError('sync failed');
    }
    return true;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('saveConsentLocal persists consent without cloud dependency', () async {
    final firebase = _FakeFirebaseService();
    final service = ConsentService(firebase);
    final now = DateTime.now().millisecondsSinceEpoch;
    final state = ConsentState(
      aiProcessing: true,
      cloudSync: false,
      acceptedLegalVersion: LegalConfig.legalVersion,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      acceptedAt: now,
    );

    await service.saveConsentLocal(state);
    final loaded = await service.loadConsent();

    expect(loaded.aiProcessing, isTrue);
    expect(loaded.cloudSync, isFalse);
    expect(loaded.acceptedLegalVersion, LegalConfig.legalVersion);
    expect(firebase.consentSyncCalls, 0);
  });

  test(
    'syncConsentToCloudIfPossible fails safely when cloud is unavailable',
    () async {
      final firebase = _FakeFirebaseService();
      final service = ConsentService(firebase);
      final now = DateTime.now().millisecondsSinceEpoch;
      final state = ConsentState(
        aiProcessing: true,
        cloudSync: true,
        acceptedLegalVersion: LegalConfig.legalVersion,
        termsAcceptedAt: now,
        privacyAcceptedAt: now,
        acceptedAt: now,
      );

      firebase.throwOnEnsureSignedIn = true;
      final authDown = await service.syncConsentToCloudIfPossible(state);
      expect(authDown, isFalse);

      firebase.throwOnEnsureSignedIn = false;
      firebase.user = _FakeUser('uid_sync');
      firebase.throwOnConsentSync = true;
      final syncDown = await service.syncConsentToCloudIfPossible(state);
      expect(syncDown, isFalse);
      expect(firebase.consentSyncCalls, 1);
    },
  );
}
