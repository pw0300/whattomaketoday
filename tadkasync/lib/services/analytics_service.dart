import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/widgets.dart';

class AnalyticsService {
  FirebaseAnalytics? get _analytics {
    if (Firebase.apps.isEmpty) return null;
    return FirebaseAnalytics.instance;
  }

  static Map<String, Object>? sanitizeParameters(
    Map<String, Object>? parameters,
  ) {
    if (parameters == null || parameters.isEmpty) {
      return parameters;
    }
    return parameters.map(
      (key, value) => MapEntry<String, Object>(key, _sanitizeValue(value)),
    );
  }

  static Object _sanitizeValue(Object value) {
    if (value is String || value is num) {
      return value;
    }
    if (value is bool) {
      return value ? 1 : 0;
    }
    return value.toString();
  }

  NavigatorObserver getObserver() {
    final analytics = _analytics;
    if (analytics == null) {
      return NavigatorObserver();
    }
    return FirebaseAnalyticsObserver(analytics: analytics);
  }

  Future<void> logEvent(String name, {Map<String, Object>? parameters}) async {
    final analytics = _analytics;
    if (analytics == null) return;
    await analytics.logEvent(
      name: name,
      parameters: sanitizeParameters(parameters),
    );
  }

  Future<void> logScreenView(String screenName, {String? screenClass}) async {
    final analytics = _analytics;
    if (analytics == null) return;
    await analytics.logScreenView(
      screenName: screenName,
      screenClass: screenClass,
    );
  }

  Future<void> logLogin() async {
    final analytics = _analytics;
    if (analytics == null) return;
    await analytics.logLogin(loginMethod: 'google');
  }

  Future<void> logSwipe(String dishId, String direction) async {
    await logEvent(
      'dish_swipe',
      parameters: {'dish_id': dishId, 'direction': direction},
    );
  }

  Future<void> logGenerated(int count) async {
    await logEvent('dish_generate_complete', parameters: {'count': count});
  }

  Future<void> setUserId(String? userId) async {
    final analytics = _analytics;
    if (analytics == null) return;
    await analytics.setUserId(id: userId);
  }

  Future<void> setUserProperties(Map<String, String> properties) async {
    final analytics = _analytics;
    if (analytics == null) return;
    for (final entry in properties.entries) {
      await analytics.setUserProperty(name: entry.key, value: entry.value);
    }
  }
}
