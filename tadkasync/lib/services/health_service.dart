import 'package:health/health.dart';

class HealthSummary {
  final double steps;
  final double estimatedCalories;

  const HealthSummary({required this.steps, required this.estimatedCalories});
}

class HealthService {
  final Health _health = Health();

  Future<HealthSummary?> fetchTodayActivity() async {
    final now = DateTime.now();
    final start = DateTime(now.year, now.month, now.day);

    final types = <HealthDataType>[HealthDataType.STEPS];

    final permissions = types
        .map((_) => HealthDataAccess.READ)
        .toList(growable: false);

    final authorized = await _health.requestAuthorization(
      types,
      permissions: permissions,
    );
    if (!authorized) return null;

    final steps = await _health.getTotalStepsInInterval(start, now) ?? 0;
    final estimatedCalories = steps * 0.04;
    return HealthSummary(
      steps: steps.toDouble(),
      estimatedCalories: estimatedCalories,
    );
  }
}
