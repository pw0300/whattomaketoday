import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';
import '../config/legal.dart';
import 'firebase_service.dart';

class ConsentState {
  final bool aiProcessing;
  final bool cloudSync;
  final String? acceptedLegalVersion;
  final int? termsAcceptedAt;
  final int? privacyAcceptedAt;
  final int? acceptedAt;
  final String source;

  const ConsentState({
    required this.aiProcessing,
    required this.cloudSync,
    this.acceptedLegalVersion,
    this.termsAcceptedAt,
    this.privacyAcceptedAt,
    this.acceptedAt,
    this.source = 'android',
  });

  factory ConsentState.defaults() => const ConsentState(
    aiProcessing: false,
    cloudSync: false,
    source: 'android',
  );

  factory ConsentState.fromJson(Map<String, dynamic> json) {
    int? asInt(dynamic value) {
      if (value is int) return value;
      if (value is num) return value.toInt();
      return int.tryParse(value?.toString() ?? '');
    }

    return ConsentState(
      aiProcessing: json['aiProcessing'] == true,
      cloudSync: json['cloudSync'] == true,
      acceptedLegalVersion: json['acceptedLegalVersion']?.toString(),
      termsAcceptedAt: asInt(json['termsAcceptedAt']),
      privacyAcceptedAt: asInt(json['privacyAcceptedAt']),
      acceptedAt: asInt(json['acceptedAt']),
      source: json['source']?.toString() ?? 'android',
    );
  }

  Map<String, dynamic> toJson() => {
    'aiProcessing': aiProcessing,
    'cloudSync': cloudSync,
    'acceptedLegalVersion': acceptedLegalVersion,
    'termsAcceptedAt': termsAcceptedAt,
    'privacyAcceptedAt': privacyAcceptedAt,
    'acceptedAt': acceptedAt,
    'source': source,
    'disclosureVersion': LegalConfig.legalVersion,
  };

  ConsentState copyWith({
    bool? aiProcessing,
    bool? cloudSync,
    String? acceptedLegalVersion,
    int? termsAcceptedAt,
    int? privacyAcceptedAt,
    int? acceptedAt,
    String? source,
  }) {
    return ConsentState(
      aiProcessing: aiProcessing ?? this.aiProcessing,
      cloudSync: cloudSync ?? this.cloudSync,
      acceptedLegalVersion: acceptedLegalVersion ?? this.acceptedLegalVersion,
      termsAcceptedAt: termsAcceptedAt ?? this.termsAcceptedAt,
      privacyAcceptedAt: privacyAcceptedAt ?? this.privacyAcceptedAt,
      acceptedAt: acceptedAt ?? this.acceptedAt,
      source: source ?? this.source,
    );
  }
}

class ConsentService {
  static const String _consentKey = 'tadka_consent';
  static const Duration _defaultSyncTimeout = Duration(seconds: 4);
  final FirebaseService _firebaseService;

  ConsentService(this._firebaseService);

  bool hasAcceptedCurrentLegalVersion(ConsentState state) {
    return state.acceptedLegalVersion == LegalConfig.legalVersion &&
        state.termsAcceptedAt != null &&
        state.privacyAcceptedAt != null;
  }

  bool canUseAi(ConsentState state) =>
      state.aiProcessing && hasAcceptedCurrentLegalVersion(state);

  bool canCloudSync(ConsentState state) =>
      state.cloudSync && hasAcceptedCurrentLegalVersion(state);

  Future<ConsentState> loadConsent() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_consentKey);
    if (raw == null || raw.isEmpty) return ConsentState.defaults();
    try {
      final decoded = jsonDecode(raw) as Map<String, dynamic>;
      return ConsentState.fromJson(decoded);
    } catch (_) {
      return ConsentState.defaults();
    }
  }

  Future<ConsentState> saveConsentLocal(ConsentState consent) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_consentKey, jsonEncode(consent.toJson()));
    return consent;
  }

  Future<bool> syncConsentToCloudIfPossible(
    ConsentState consent, {
    Duration timeout = _defaultSyncTimeout,
  }) async {
    try {
      final user =
          _firebaseService.currentUser ??
          await _firebaseService.ensureSignedIn().timeout(timeout);
      if (user == null) return false;
      final synced = await _firebaseService
          .syncConsentToCloudWithResult(user.uid, consent.toJson())
          .timeout(timeout);
      return synced;
    } catch (_) {
      return false;
    }
  }

  Future<ConsentState> saveConsent(ConsentState consent) async {
    await saveConsentLocal(consent);
    await syncConsentToCloudIfPossible(consent);
    return consent;
  }

  Future<ConsentState> fetchAndMergeConsent() async {
    final local = await loadConsent();
    final user = _firebaseService.currentUser;
    if (user == null) return local;

    final cloud = await _firebaseService.fetchConsentFromCloud(user.uid);
    if (cloud == null) return local;

    final merged = ConsentState.fromJson({...local.toJson(), ...cloud});
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_consentKey, jsonEncode(merged.toJson()));
    return merged;
  }
}
