import 'dart:convert';
import 'dart:developer' as dev;

import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/models.dart';
import 'firebase_service.dart';

class RecommendationCandidateTrace {
  final Dish dish;
  final String source;
  final int rank;
  final double? retrievalScore;
  final double? rerankScore;
  final double? score;
  final String? queryVariant;
  final String? namespace;
  final List<String>? filterApplied;
  final int? preRerankRank;
  final int? postRerankRank;
  final List<String>? reasonTags;

  const RecommendationCandidateTrace({
    required this.dish,
    required this.source,
    required this.rank,
    this.retrievalScore,
    this.rerankScore,
    this.score,
    this.queryVariant,
    this.namespace,
    this.filterApplied,
    this.preRerankRank,
    this.postRerankRank,
    this.reasonTags,
  });
}

class _RecommendationAssignment {
  final String runId;
  final String dishId;
  final int rank;
  final String source;
  final String context;
  final int createdAt;
  final String platform;

  const _RecommendationAssignment({
    required this.runId,
    required this.dishId,
    required this.rank,
    required this.source,
    required this.context,
    required this.createdAt,
    required this.platform,
  });

  Map<String, dynamic> toJson() => <String, dynamic>{
    'runId': runId,
    'dishId': dishId,
    'rank': rank,
    'source': source,
    'context': context,
    'createdAt': createdAt,
    'platform': platform,
  };

  factory _RecommendationAssignment.fromJson(Map<String, dynamic> json) {
    return _RecommendationAssignment(
      runId: json['runId']?.toString() ?? '',
      dishId: json['dishId']?.toString() ?? '',
      rank: json['rank'] is num ? (json['rank'] as num).toInt() : 0,
      source: json['source']?.toString() ?? 'generated',
      context: json['context']?.toString() ?? 'unknown',
      createdAt: json['createdAt'] is num ? (json['createdAt'] as num).toInt() : 0,
      platform: json['platform']?.toString() ?? 'android',
    );
  }
}

class RecommendationTraceService {
  RecommendationTraceService._();

  static final RecommendationTraceService instance = RecommendationTraceService._();

  static const _assignmentsKey = 'tadka_recommendation_assignments';
  static const _maxAssignments = 240;

  final Uuid _uuid = const Uuid();
  final Set<String> _emittedOutcomeKeys = <String>{};
  FirebaseService? _firebaseService;

  void configure(FirebaseService firebaseService) {
    _firebaseService = firebaseService;
  }

  FirebaseService get _firebaseServiceInstance => _firebaseService ??= FirebaseService();

  Future<String?> persistRecommendationRun({
    required UserProfile profile,
    required String context,
    required int requestedCount,
    required List<RecommendationCandidateTrace> candidates,
    String mode = 'batch',
    String? note,
    String? userId,
  }) async {
    if (candidates.isEmpty) return null;

    final runId = _uuid.v4();
    await _rememberAssignments(runId, context, candidates);

    final uid = await _resolveUserId(profile: profile, explicitUserId: userId);
    if (uid == null || uid.isEmpty) {
      return runId;
    }

    try {
      await _firebaseServiceInstance.saveRecommendationRun(
        uid,
        runId,
        <String, dynamic>{
          'runId': runId,
          'platform': 'android',
          'context': context,
          'requestedCount': requestedCount,
          'candidateCount': candidates.length,
          'mode': mode,
          'note': note,
          'profileSnapshot': _buildProfileSnapshot(profile),
          'createdAtMs': DateTime.now().millisecondsSinceEpoch,
        },
        candidates
            .map(
              (candidate) => <String, dynamic>{
                'runId': runId,
                'dishId': candidate.dish.id,
                'rank': candidate.rank,
                'source': candidate.source,
                'context': context,
                'retrievalScore': candidate.retrievalScore,
                'rerankScore': candidate.rerankScore,
                'score': candidate.score ?? candidate.dish.matchScore,
                'queryVariant': candidate.queryVariant,
                'namespace': candidate.namespace,
                'filterApplied': candidate.filterApplied ?? const <String>[],
                'preRerankRank': candidate.preRerankRank,
                'postRerankRank': candidate.postRerankRank ?? candidate.rank,
                'reasonTags': candidate.reasonTags ?? const <String>[],
                'dish': _dishSnapshot(candidate.dish),
                'createdAtMs': DateTime.now().millisecondsSinceEpoch,
              },
            )
            .toList(growable: false),
      );
    } catch (error) {
      dev.log(
        'Failed to persist recommendation run: $error',
        name: 'RecommendationTraceService',
      );
    }

    return runId;
  }

  Future<void> recordOutcomeForDish(
    Dish dish,
    String outcome, {
    Map<String, Object?> extras = const <String, Object?>{},
  }) async {
    final assignment = await _readAssignmentForDish(dish.id);
    if (assignment == null) return;

    final resolvedOutcomeKey = '${assignment.runId}:${dish.id}:$outcome';
    if ((outcome == 'shown' || outcome == 'planned') &&
        _emittedOutcomeKeys.contains(resolvedOutcomeKey)) {
      return;
    }
    _emittedOutcomeKeys.add(resolvedOutcomeKey);

    final uid = await _resolveUserId();
    if (uid == null || uid.isEmpty) {
      return;
    }

    try {
      final payload = <String, dynamic>{
        'runId': assignment.runId,
        'dishId': dish.id,
        'outcome': outcome,
        'source': assignment.source,
        'rank': assignment.rank,
        'context': assignment.context,
        'platform': 'android',
        'dish': _dishSnapshot(dish),
        'createdAtMs': DateTime.now().millisecondsSinceEpoch,
      };
      extras.forEach((key, value) {
        if (value != null) {
          payload[key] = value;
        }
      });
      await _firebaseServiceInstance.recordRecommendationOutcome(
        uid,
        assignment.runId,
        payload,
      );
    } catch (error) {
      dev.log(
        'Failed to persist recommendation outcome: $error',
        name: 'RecommendationTraceService',
      );
    }
  }

  Future<void> recordPlanChanges(
    List<DayPlan> previousPlan,
    List<DayPlan> nextPlan,
  ) async {
    final previousCounts = _countPlannedDishes(previousPlan);
    final nextCounts = _countPlannedDishes(nextPlan);
    final futures = <Future<void>>[];

    nextCounts.forEach((key, dishes) {
      final previous = previousCounts[key] ?? const <Dish>[];
      if (dishes.length <= previous.length) {
        return;
      }
      for (var index = previous.length; index < dishes.length; index++) {
        futures.add(
          recordOutcomeForDish(
            dishes[index],
            'planned',
            extras: const <String, Object?>{'mealPlanEvent': 'added_to_plan'},
          ),
        );
      }
    });

    previousCounts.forEach((key, dishes) {
      final next = nextCounts[key] ?? const <Dish>[];
      if (dishes.length <= next.length) {
        return;
      }
      for (var index = next.length; index < dishes.length; index++) {
        futures.add(
          recordOutcomeForDish(
            dishes[index],
            'removed_from_plan',
            extras: const <String, Object?>{
              'mealPlanEvent': 'removed_from_plan',
            },
          ),
        );
      }
    });

    if (futures.isEmpty) return;
    await Future.wait(futures);
  }

  Future<String?> _resolveUserId({
    UserProfile? profile,
    String? explicitUserId,
  }) async {
    final direct = explicitUserId?.trim();
    if (direct != null && direct.isNotEmpty) return direct;

    final profileUid = profile?.uid?.trim();
    if (profileUid != null && profileUid.isNotEmpty) return profileUid;

    try {
      // Keep local recommendation tracing available without forcing cloud auth.
      final existing = _firebaseServiceInstance.currentUser?.uid.trim();
      if (existing != null && existing.isNotEmpty) {
        return existing;
      }
      return null;
    } catch (error) {
      dev.log(
        'Unable to resolve user for recommendation trace: $error',
        name: 'RecommendationTraceService',
      );
      return null;
    }
  }

  Future<Map<String, _RecommendationAssignment>> _readAssignments() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_assignmentsKey);
      if (raw == null || raw.isEmpty) {
        return <String, _RecommendationAssignment>{};
      }
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic>) {
        return <String, _RecommendationAssignment>{};
      }
      return decoded.map(
        (key, value) => MapEntry(
          key,
          _RecommendationAssignment.fromJson(
            (value as Map).cast<String, dynamic>(),
          ),
        ),
      );
    } catch (error) {
      dev.log(
        'Recommendation assignment cache unavailable: $error',
        name: 'RecommendationTraceService',
      );
      return <String, _RecommendationAssignment>{};
    }
  }

  Future<void> _writeAssignments(
    Map<String, _RecommendationAssignment> assignments,
  ) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final sortedEntries = assignments.entries.toList(growable: false)
        ..sort((left, right) => right.value.createdAt.compareTo(left.value.createdAt));
      final trimmed = sortedEntries.take(_maxAssignments);
      final payload = <String, dynamic>{
        for (final entry in trimmed) entry.key: entry.value.toJson(),
      };
      await prefs.setString(_assignmentsKey, jsonEncode(payload));
    } catch (error) {
      dev.log(
        'Recommendation assignment write skipped: $error',
        name: 'RecommendationTraceService',
      );
    }
  }

  Future<void> _rememberAssignments(
    String runId,
    String context,
    List<RecommendationCandidateTrace> candidates,
  ) async {
    final assignments = await _readAssignments();
    final now = DateTime.now().millisecondsSinceEpoch;

    for (var index = 0; index < candidates.length; index++) {
      final candidate = candidates[index];
      assignments[candidate.dish.id] = _RecommendationAssignment(
        runId: runId,
        dishId: candidate.dish.id,
        rank: candidate.rank,
        source: candidate.source,
        context: context,
        createdAt: now + index,
        platform: 'android',
      );
    }

    await _writeAssignments(assignments);
  }

  Future<_RecommendationAssignment?> _readAssignmentForDish(String dishId) async {
    final assignments = await _readAssignments();
    return assignments[dishId];
  }

  Map<String, List<Dish>> _countPlannedDishes(List<DayPlan> plan) {
    final counts = <String, List<Dish>>{};
    for (final dish in _extractPlannedDishes(plan)) {
      if (dish.id.isEmpty) {
        continue;
      }
      counts.putIfAbsent(dish.id, () => <Dish>[]).add(dish);
    }
    return counts;
  }

  List<Dish> _extractPlannedDishes(List<DayPlan> plan) {
    final dishes = <Dish>[];
    for (final day in plan) {
      if (day.lunch != null) dishes.add(day.lunch!);
      if (day.dinner != null) dishes.add(day.dinner!);
    }
    return dishes;
  }

  Map<String, dynamic> _buildProfileSnapshot(UserProfile profile) {
    return <String, dynamic>{
      'dietaryPreference': profile.dietaryPreference,
      'cuisines': profile.cuisines,
      'allergens': profile.allergens
          .map((item) => item.toString().split('.').last)
          .toList(growable: false),
      'conditions': profile.conditions
          .map((item) => item.toString().split('.').last)
          .toList(growable: false),
      'mealsPerDay': profile.mealsPerDay,
      'spicePreference': profile.spicePreference,
      'adaptiveMacros': profile.adaptiveMacros,
      'strictMedical': profile.strictMedical,
    };
  }

  Map<String, dynamic> _dishSnapshot(Dish dish) {
    return <String, dynamic>{
      'id': dish.id,
      'name': dish.name,
      'localName': dish.localName,
      'cuisine': dish.cuisine,
      'type': dish.type.toString().split('.').last,
      'primaryIngredient': dish.primaryIngredient,
      'tags': dish.tags,
      'healthTags': dish.healthTags ?? const <String>[],
    };
  }
}




