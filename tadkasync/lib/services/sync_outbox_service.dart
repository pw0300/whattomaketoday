import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';

import 'firebase_service.dart';
import 'local_store.dart';

class SyncOutboxService {
  static const String _typeProfile = 'profile';
  static const String _typeConsent = 'consent';

  final LocalStore _store;
  final FirebaseService _firebase;
  final Uuid _uuid;
  final math.Random _random = math.Random();

  bool _processing = false;
  final ValueNotifier<int> pendingCount = ValueNotifier<int>(0);

  SyncOutboxService(
    this._store,
    this._firebase, {
    Uuid? uuid,
  }) : _uuid = uuid ?? const Uuid() {
    unawaited(refreshPendingCount());
  }

  Future<void> enqueueProfileSync(Map<String, dynamic> payload) {
    return _enqueue(
      type: _typeProfile,
      payload: payload,
    );
  }

  Future<void> enqueueConsentSync(Map<String, dynamic> payload) {
    return _enqueue(
      type: _typeConsent,
      payload: payload,
    );
  }

  Future<void> processPending({int maxTasks = 10}) async {
    if (_processing) return;
    _processing = true;
    try {
      final tasks = await _store.loadSyncOutbox();
      if (tasks.isEmpty) return;
      var now = DateTime.now().millisecondsSinceEpoch;
      var processed = 0;
      for (var i = 0; i < tasks.length && processed < maxTasks; i++) {
        final task = tasks[i];
        final nextAttemptAt = task['nextAttemptAt'] as int? ?? 0;
        if (nextAttemptAt > now) continue;

        final success = await _processTask(task);
        if (success) {
          tasks.removeAt(i);
          i--;
        } else {
          final attempts = (task['attempts'] as int? ?? 0) + 1;
          now = DateTime.now().millisecondsSinceEpoch;
          task['attempts'] = attempts;
          task['lastAttemptAt'] = now;
          task['nextAttemptAt'] = now + _computeBackoff(attempts).inMilliseconds;
          tasks[i] = task;
        }
        processed++;
      }
      await _store.saveSyncOutbox(tasks);
    } finally {
      _processing = false;
      await refreshPendingCount();
    }
  }

  Future<int> refreshPendingCount() async {
    final tasks = await _store.loadSyncOutbox();
    pendingCount.value = tasks.length;
    return tasks.length;
  }

  Future<bool> hasPendingTasks() async {
    return (await refreshPendingCount()) > 0;
  }

  Future<void> _enqueue({
    required String type,
    required Map<String, dynamic> payload,
  }) async {
    final tasks = await _store.loadSyncOutbox();
    final now = DateTime.now().millisecondsSinceEpoch;

    // Keep at most one pending task per type; the latest snapshot wins.
    tasks.removeWhere((task) => task['type'] == type);
    tasks.add({
      'id': _uuid.v4(),
      'type': type,
      'payload': payload,
      'createdAt': now,
      'lastAttemptAt': null,
      'nextAttemptAt': now,
      'attempts': 0,
    });
    await _store.saveSyncOutbox(tasks);
    await refreshPendingCount();
  }

  Future<bool> _processTask(Map<String, dynamic> task) async {
    final type = task['type']?.toString();
    final payload = task['payload'];
    if (payload is! Map) return true;
    final data = payload.cast<String, dynamic>();

    final user = _firebase.currentUser ?? await _firebase.ensureSignedIn();
    if (user == null) return false;

    switch (type) {
      case _typeProfile:
        return _firebase.syncStateToCloudWithResult(user.uid, {
          'profile': data,
        });
      case _typeConsent:
        return _firebase.syncConsentToCloudWithResult(user.uid, data);
      default:
        // Unknown task type should not block queue forever.
        return true;
    }
  }

  Duration _computeBackoff(int attempts) {
    final cappedAttempts = attempts.clamp(1, 8);
    final baseSeconds = 10 * (1 << (cappedAttempts - 1));
    final cappedSeconds = baseSeconds > 15 * 60 ? 15 * 60 : baseSeconds;
    final jitterMs = _random.nextInt(900);
    return Duration(seconds: cappedSeconds, milliseconds: jitterMs);
  }
}
