import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:tadkasync/services/analytics_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('analytics service becomes a no-op before Firebase initializes', () async {
    final service = AnalyticsService();

    expect(service.getObserver(), isA<NavigatorObserver>());
    await service.logEvent('startup_safe');
    await service.logScreenView('bootstrap');
    await service.logLogin();
    await service.setUserId('user-1');
    await service.setUserProperties({'tier': 'free'});
  });

  test('analytics service sanitizes unsupported parameter types', () {
    final sanitized = AnalyticsService.sanitizeParameters({
      'ai_processing_consent': true,
      'cloud_sync_consent': false,
      'count': 2,
      'tier': 'free',
      'extra': Uri.parse('https://example.com'),
    });

    expect(sanitized, {
      'ai_processing_consent': 1,
      'cloud_sync_consent': 0,
      'count': 2,
      'tier': 'free',
      'extra': 'https://example.com',
    });
  });
}
