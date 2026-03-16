import 'package:flutter/foundation.dart';

class AppEnv {
  static const String projectId = 'whattoeat-91e87';
  static const String region = 'us-central1';
  static const String cloudFunctionsBaseUrl =
      'https://$region-$projectId.cloudfunctions.net';
  static const bool enableAppCheck = bool.fromEnvironment(
    'ENABLE_APP_CHECK',
    defaultValue: kReleaseMode,
  );
}



