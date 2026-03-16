import 'dart:developer' as dev;

import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:timezone/data/latest.dart' as tz;
import 'package:timezone/timezone.dart' as tz;

import '../models/models.dart';

class NotificationService {
  static const _mealBreakfastId = 1001;
  static const _mealLunchId = 1002;
  static const _mealDinnerId = 1003;

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();

  bool _loggedExactAlarmFallback = false;
  bool _initialized = false;
  Future<void>? _initFuture;

  Future<void> init() {
    final inFlight = _initFuture;
    if (inFlight != null) return inFlight;
    _initFuture = _initInternal();
    return _initFuture!;
  }

  Future<void> _initInternal() async {
    if (_initialized) return;

    const androidSettings = AndroidInitializationSettings(
      '@mipmap/ic_launcher',
    );
    const initSettings = InitializationSettings(android: androidSettings);
    await _plugin.initialize(
      settings: initSettings,
      onDidReceiveNotificationResponse: (details) {
        dev.log(
          'Notification tapped: ${details.payload}',
          name: 'NotificationService',
        );
      },
    );

    tz.initializeTimeZones();
    try {
      final zone = await FlutterTimezone.getLocalTimezone();
      tz.setLocalLocation(tz.getLocation(zone.identifier));
    } catch (e) {
      try {
        tz.setLocalLocation(tz.getLocation('UTC'));
      } catch (_) {
        tz.setLocalLocation(tz.UTC);
      }
      dev.log('Failed to initialize timezone: $e', name: 'NotificationService');
    }
    _initialized = true;
  }

  Future<void> requestPermissions() async {
    await init();
    final android = _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    await android?.requestNotificationsPermission();
  }

  Future<void> scheduleMealReminders(ReminderSettings settings) async {
    await init();
    await _plugin.cancel(id: _mealBreakfastId);
    await _plugin.cancel(id: _mealLunchId);
    await _plugin.cancel(id: _mealDinnerId);

    if (!settings.mealRemindersEnabled) return;

    await _scheduleDaily(
      id: _mealBreakfastId,
      title: 'Breakfast time',
      body: 'Plan your breakfast and get cooking.',
      minutes: settings.breakfastMinutes,
    );
    await _scheduleDaily(
      id: _mealLunchId,
      title: 'Lunch time',
      body: 'Time for lunch. Check your plan.',
      minutes: settings.lunchMinutes,
    );
    await _scheduleDaily(
      id: _mealDinnerId,
      title: 'Dinner time',
      body: "Dinner reminder. What's on the menu?",
      minutes: settings.dinnerMinutes,
    );
  }

  Future<void> clearPantryExpiryReminders() async {
    await init();
    await _cancelByPayloadPrefix('pantry:');
  }

  Future<void> clearDefrostReminders() async {
    await init();
    await _cancelByPayloadPrefix('defrost:');
  }

  Future<void> schedulePantryExpiry(List<PantryItem> items) async {
    await init();
    await clearPantryExpiryReminders();
    for (final item in items) {
      final expiry = item.expiryDate;
      if (expiry == null) continue;
      final id = _expiryId(item.id);
      await _plugin.cancel(id: id);
      final reminderTime = tz.TZDateTime(
        tz.local,
        expiry.year,
        expiry.month,
        expiry.day,
        9,
      );
      if (reminderTime.isAfter(tz.TZDateTime.now(tz.local))) {
        await _scheduleZoned(
          id: id,
          title: 'Expiry reminder',
          body: '${item.name} expires soon.',
          when: reminderTime,
          payload: 'pantry:${item.id}',
        );
      }
    }
  }

  Future<void> scheduleDefrostReminder({
    required int id,
    required DateTime mealTime,
    required String title,
    String? body,
  }) async {
    await init();
    await _plugin.cancel(id: id);
    final when = tz.TZDateTime.from(mealTime, tz.local);
    if (when.isBefore(tz.TZDateTime.now(tz.local))) return;
    await _scheduleZoned(
      id: id,
      title: title,
      body: body ?? 'Defrost ingredients now.',
      when: when,
      payload: 'defrost:$id',
    );
  }

  Future<void> _scheduleDaily({
    required int id,
    required String title,
    required String body,
    required int minutes,
  }) async {
    final dayMinutes = minutes.clamp(0, 1439).toInt();
    final now = tz.TZDateTime.now(tz.local);
    var scheduled = tz.TZDateTime(
      tz.local,
      now.year,
      now.month,
      now.day,
      dayMinutes ~/ 60,
      dayMinutes % 60,
    );
    if (scheduled.isBefore(now)) {
      scheduled = scheduled.add(const Duration(days: 1));
    }

    await _scheduleZoned(
      id: id,
      title: title,
      body: body,
      when: scheduled,
      matchDateTimeComponents: DateTimeComponents.time,
      payload: 'meal:$id',
    );
  }

  Future<void> _scheduleZoned({
    required int id,
    required String title,
    required String body,
    required tz.TZDateTime when,
    String? payload,
    DateTimeComponents? matchDateTimeComponents,
  }) async {
    try {
      await _plugin.zonedSchedule(
        id: id,
        title: title,
        body: body,
        scheduledDate: when,
        notificationDetails: _details(),
        payload: payload,
        androidScheduleMode: AndroidScheduleMode.exactAllowWhileIdle,
        matchDateTimeComponents: matchDateTimeComponents,
      );
      return;
    } on PlatformException catch (e) {
      if (e.code != 'exact_alarms_not_permitted') {
        dev.log(
          'Notification scheduling failed: $e',
          name: 'NotificationService',
        );
        return;
      }
    } catch (e) {
      dev.log(
        'Notification scheduling failed: $e',
        name: 'NotificationService',
      );
      return;
    }

    if (!_loggedExactAlarmFallback) {
      _loggedExactAlarmFallback = true;
      dev.log(
        'Exact alarms are not permitted, falling back to inexact notifications.',
        name: 'NotificationService',
      );
    }

    try {
      await _plugin.zonedSchedule(
        id: id,
        title: title,
        body: body,
        scheduledDate: when,
        notificationDetails: _details(),
        payload: payload,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        matchDateTimeComponents: matchDateTimeComponents,
      );
    } catch (e) {
      dev.log(
        'Fallback notification scheduling failed: $e',
        name: 'NotificationService',
      );
    }
  }

  int _expiryId(String itemId) => 10000 + itemId.hashCode.abs() % 90000;

  Future<void> _cancelByPayloadPrefix(String prefix) async {
    final pending = await _plugin.pendingNotificationRequests();
    for (final request in pending) {
      final payload = request.payload ?? '';
      if (payload.startsWith(prefix)) {
        await _plugin.cancel(id: request.id);
      }
    }
  }

  NotificationDetails _details() {
    const android = AndroidNotificationDetails(
      'tadka_reminders',
      'Meal Reminders',
      channelDescription: 'Meal and pantry reminder alerts',
      importance: Importance.high,
      priority: Priority.high,
    );
    return const NotificationDetails(android: android);
  }
}
