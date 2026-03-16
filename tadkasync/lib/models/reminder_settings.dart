import 'package:flutter/material.dart';

class ReminderSettings {
  final bool mealRemindersEnabled;
  final bool pantryExpiryEnabled;
  final bool defrostRemindersEnabled;
  final int breakfastMinutes;
  final int lunchMinutes;
  final int dinnerMinutes;
  final int defrostLeadHours;

  const ReminderSettings({
    required this.mealRemindersEnabled,
    required this.pantryExpiryEnabled,
    required this.defrostRemindersEnabled,
    required this.breakfastMinutes,
    required this.lunchMinutes,
    required this.dinnerMinutes,
    required this.defrostLeadHours,
  });

  factory ReminderSettings.defaults() => const ReminderSettings(
        mealRemindersEnabled: true,
        pantryExpiryEnabled: true,
        defrostRemindersEnabled: true,
        breakfastMinutes: 8 * 60,
        lunchMinutes: 13 * 60,
        dinnerMinutes: 19 * 60,
        defrostLeadHours: 6,
      );

  ReminderSettings copyWith({
    bool? mealRemindersEnabled,
    bool? pantryExpiryEnabled,
    bool? defrostRemindersEnabled,
    int? breakfastMinutes,
    int? lunchMinutes,
    int? dinnerMinutes,
    int? defrostLeadHours,
  }) {
    return ReminderSettings(
      mealRemindersEnabled:
          mealRemindersEnabled ?? this.mealRemindersEnabled,
      pantryExpiryEnabled: pantryExpiryEnabled ?? this.pantryExpiryEnabled,
      defrostRemindersEnabled:
          defrostRemindersEnabled ?? this.defrostRemindersEnabled,
      breakfastMinutes: breakfastMinutes ?? this.breakfastMinutes,
      lunchMinutes: lunchMinutes ?? this.lunchMinutes,
      dinnerMinutes: dinnerMinutes ?? this.dinnerMinutes,
      defrostLeadHours: defrostLeadHours ?? this.defrostLeadHours,
    );
  }

  TimeOfDay get breakfastTime => _toTimeOfDay(breakfastMinutes);
  TimeOfDay get lunchTime => _toTimeOfDay(lunchMinutes);
  TimeOfDay get dinnerTime => _toTimeOfDay(dinnerMinutes);

  factory ReminderSettings.fromJson(Map<String, dynamic> json) {
    return ReminderSettings(
      mealRemindersEnabled: (json['mealRemindersEnabled'] as bool?) ?? true,
      pantryExpiryEnabled: (json['pantryExpiryEnabled'] as bool?) ?? true,
      defrostRemindersEnabled:
          (json['defrostRemindersEnabled'] as bool?) ?? true,
      breakfastMinutes: (json['breakfastMinutes'] as int?) ?? 8 * 60,
      lunchMinutes: (json['lunchMinutes'] as int?) ?? 13 * 60,
      dinnerMinutes: (json['dinnerMinutes'] as int?) ?? 19 * 60,
      defrostLeadHours: (json['defrostLeadHours'] as int?) ?? 6,
    );
  }

  Map<String, dynamic> toJson() => {
        'mealRemindersEnabled': mealRemindersEnabled,
        'pantryExpiryEnabled': pantryExpiryEnabled,
        'defrostRemindersEnabled': defrostRemindersEnabled,
        'breakfastMinutes': breakfastMinutes,
        'lunchMinutes': lunchMinutes,
        'dinnerMinutes': dinnerMinutes,
        'defrostLeadHours': defrostLeadHours,
      };

  static TimeOfDay _toTimeOfDay(int minutes) {
    final hour = minutes ~/ 60;
    final minute = minutes % 60;
    return TimeOfDay(hour: hour % 24, minute: minute);
  }

  static int toMinutes(TimeOfDay time) => time.hour * 60 + time.minute;
}
