import 'dart:async';
import 'dart:convert';
import 'dart:developer' as dev;
import 'package:http/http.dart' as http;
import 'package:firebase_app_check/firebase_app_check.dart';
import '../config/env.dart';
import '../models/models.dart';
import 'firebase_service.dart';
import 'recommendation_trace_service.dart';
import 'instrumented_http_client.dart';
import 'recommendation_feedback_service.dart';
import 'recommendation_engine.dart';
import 'consent_service.dart';
import '../data/starter_dishes.dart';
import 'package:uuid/uuid.dart';
import '../config/system_instructions.dart';

class GeminiService {
  final FirebaseService _firebaseService;
  final ConsentService? _consentService;
  final Uuid _uuid = const Uuid();
  final http.Client _httpClient;
  static const Duration _requestTimeout = Duration(seconds: 20);
  static const Duration _baseRetryDelay = Duration(milliseconds: 500);
  static const int _maxNetworkAttempts = 3;
  static const int _maxResultsPerRequest = 10;
  static const Set<String> _strictDiets = {'keto', 'paleo', 'vegan'};

  GeminiService(
    this._firebaseService, {
    ConsentService? consentService,
    http.Client? httpClient,
  }) : _consentService = consentService,
       _httpClient = httpClient ?? InstrumentedHttpClient(inner: http.Client()) {
    RecommendationTraceService.instance.configure(_firebaseService);
  }

  Future<bool> _canUseAi() async {
    final service = _consentService;
    if (service == null) return true;
    final consent = await service.loadConsent();
    return service.canUseAi(consent);
  }

  // --- Helpers ---

  Future<Map<String, String>> _getAuthHeaders() async {
    // Keep non-release builds local-first unless the user already chose to sign in.
    final user =
        _firebaseService.currentUser ??
        (AppEnv.enableAppCheck ? await _firebaseService.ensureSignedIn() : null);
    if (user == null) {
      throw Exception('User not authenticated');
    }
    final token = await user.getIdToken();
    final headers = <String, String>{
      'Content-Type': 'application/json',
      'Authorization': 'Bearer $token',
    };
    if (AppEnv.enableAppCheck) {
      try {
        final appCheckToken = await FirebaseAppCheck.instance.getToken();
        if (appCheckToken != null && appCheckToken.isNotEmpty) {
          headers['X-Firebase-AppCheck'] = appCheckToken;
        }
      } catch (e) {
        dev.log("App Check token unavailable: $e", name: 'GeminiService');
      }
    }
    return headers;
  }

  String _buildConstraintPrompt(UserProfile profile) {
    final List<String> parts = [];
    if (profile.dietaryPreference != 'Any') {
      parts.add('Diet: ${profile.dietaryPreference}');
    }
    if (profile.mealsPerDay != null) {
      if (profile.mealsPerDay! <= 2) {
        parts.add(
          'Meal pattern: ${profile.mealsPerDay} meals per day focused on lunch and dinner. Avoid breakfast and snacks unless there are not enough relevant options.',
        );
      } else {
        parts.add('Meal pattern: ${profile.mealsPerDay} meals per day');
      }
    }
    if ((profile.spicePreference ?? '').trim().isNotEmpty) {
      parts.add('Spice preference: ${profile.spicePreference}');
    }
    if (profile.allergens.isNotEmpty) {
      parts.add(
        'No: ${profile.allergens.map((e) => e.toString().split('.').last).join(', ')}',
      );
    }
    if (profile.conditions.isNotEmpty) {
      parts.add(
        'Health: ${profile.conditions.map((e) => e.toString().split('.').last).join(', ')}',
      );
    }
    if (profile.customNotes.isNotEmpty) {
      final sanitized = profile.customNotes
          .replaceAll(RegExp(r'[\x00-\x1F\x7F]'), '')
          .trim();
      if (sanitized.isNotEmpty) {
        final truncated = sanitized.length > 200
            ? sanitized.substring(0, 200)
            : sanitized;
        parts.add('Note: "$truncated"');
      }
    }
    if ((profile.likedDishes ?? const <String>[]).isNotEmpty) {
      parts.add('Prefer dishes similar to: ${profile.likedDishes!.join(', ')}');
    }
    if ((profile.dislikedDishes ?? const <String>[]).isNotEmpty) {
      parts.add(
        'Avoid dishes similar to: ${profile.dislikedDishes!.join(', ')}',
      );
    }
    final tasteProfile = summarizeRecommendationSignals(
      profile.recommendationSignals,
    );
    if (tasteProfile.isNotEmpty) {
      parts.add(tasteProfile);
    }
    return parts.join('. ');
  }

  Future<http.Response> _postJson(
    String path, {
    required Map<String, String> headers,
    required String body,
  }) async {
    Object? lastError;
    for (var attempt = 0; attempt < _maxNetworkAttempts; attempt++) {
      try {
        final response = await _httpClient
            .post(
              Uri.parse('${AppEnv.cloudFunctionsBaseUrl}/$path'),
              headers: headers,
              body: body,
            )
            .timeout(_requestTimeout);
        if (_isRetryableStatus(response.statusCode) &&
            attempt < _maxNetworkAttempts - 1) {
          await Future<void>.delayed(_retryDelay(attempt));
          continue;
        }
        return response;
      } on TimeoutException catch (error) {
        lastError = error;
      } on http.ClientException catch (error) {
        lastError = error;
      }

      if (attempt < _maxNetworkAttempts - 1) {
        await Future<void>.delayed(_retryDelay(attempt));
      }
    }

    if (lastError != null) {
      throw Exception(lastError.toString());
    }
    throw Exception('Request failed after retries');
  }

  bool _isRetryableStatus(int statusCode) {
    return statusCode == 408 || statusCode == 429 || statusCode >= 500;
  }

  Duration _retryDelay(int attempt) {
    return Duration(
      milliseconds: _baseRetryDelay.inMilliseconds * (1 << attempt),
    );
  }

  String _asString(dynamic value, {String fallback = ''}) {
    if (value == null) return fallback;
    final text = value.toString().trim();
    return text.isEmpty ? fallback : text;
  }

  List<String> _asStringList(dynamic value) {
    if (value is! List) return <String>[];
    return value
        .map((item) => item?.toString().trim() ?? '')
        .where((item) => item.isNotEmpty)
        .toList();
  }

  List<dynamic> _asList(dynamic value) {
    if (value is! List) return const <dynamic>[];
    return value;
  }

  String _normalizeDishName(String value) {
    return value.trim().toLowerCase();
  }

  List<Dish> _filterExcludedDishes(List<Dish> dishes, List<String> exclude) {
    if (exclude.isEmpty) return dishes;
    final blocked = exclude
        .map(_normalizeDishName)
        .where((name) => name.isNotEmpty)
        .toSet();
    if (blocked.isEmpty) return dishes;
    return dishes
        .where((dish) {
          final english = _normalizeDishName(dish.name);
          final local = _normalizeDishName(dish.localName);
          return !blocked.contains(english) && !blocked.contains(local);
        })
        .toList(growable: false);
  }

  List<Dish> _buildRecoveryDishes(
    UserProfile profile,
    int count, {
    List<Dish> seed = const <Dish>[],
    List<String> exclude = const <String>[],
  }) {
    final preserved = seed.take(count).toList(growable: false);
    if (preserved.length >= count) {
      return preserved;
    }

    final blocked = <String>{
      ...exclude.map(_normalizeDishName),
      ...preserved.expand(
        (dish) => <String>[
          _normalizeDishName(dish.name),
          _normalizeDishName(dish.localName),
        ],
      ),
    };

    final fallbackPool = buildStarterFallbackDishes(profile, count * 2)
        .where((dish) {
          final english = _normalizeDishName(dish.name);
          final local = _normalizeDishName(dish.localName);
          return !blocked.contains(english) && !blocked.contains(local);
        })
        .toList(growable: false);

    return [...preserved, ...fallbackPool].take(count).toList(growable: false);
  }

  Future<void> _traceRecommendationRun(
    UserProfile profile, {
    required String context,
    required int requestedCount,
    required List<Dish> dishes,
    required Map<String, String> sourceByDishId,
    String? note,
  }) async {
    if (dishes.isEmpty) return;
    await RecommendationTraceService.instance.persistRecommendationRun(
      userId: profile.uid,
      profile: profile,
      context: context,
      requestedCount: requestedCount,
      note: note,
      candidates: [
        for (var index = 0; index < dishes.length; index++)
          RecommendationCandidateTrace(
            dish: dishes[index],
            source: sourceByDishId[dishes[index].id] ?? 'generated',
            rank: index + 1,
            score: dishes[index].matchScore,
          ),
      ],
    );
  }

  Map<String, String> _candidateSourceMap({
    List<Dish> starter = const <Dish>[],
    List<Dish> cache = const <Dish>[],
    List<Dish> generated = const <Dish>[],
  }) {
    final map = <String, String>{};
    for (final dish in starter) {
      map[dish.id] = 'starter';
    }
    for (final dish in cache) {
      map[dish.id] = 'cached';
    }
    for (final dish in generated) {
      map[dish.id] = 'generated';
    }
    return map;
  }

  double _asDouble(dynamic value) {
    if (value is num) return value.toDouble();
    return double.tryParse(value?.toString() ?? '') ?? 0;
  }

  String _calculateComplexity(UserProfile profile) {
    final allergenCount = profile.allergens.length;
    final isStrictDiet = _strictDiets.contains(
      profile.dietaryPreference.trim().toLowerCase(),
    );

    if (allergenCount >= 3 || (allergenCount >= 2 && isStrictDiet)) {
      return 'high';
    }
    if (allergenCount >= 1 || isStrictDiet) {
      return 'medium';
    }
    return 'low';
  }

  Map<String, dynamic> _profileRoutingHint(UserProfile profile) {
    return {
      'allergens': profile.allergens
          .map((e) => e.toString().split('.').last)
          .toList(),
      'dietaryPreference': profile.dietaryPreference,
    };
  }

  Map<String, dynamic> _configForTask(String taskType) {
    switch (taskType) {
      case 'cook':
        return {'maxOutputTokens': 4000, 'temperature': 0.3};
      case 'enrich':
        return {'maxOutputTokens': 900, 'temperature': 0.3};
      case 'feed':
      default:
        return {'maxOutputTokens': 300, 'temperature': 0.4};
    }
  }

  // --- Generation ---

  Future<List<Dish>> generateNewDishes(
    int count,
    UserProfile profile, {
    VibeMode context = VibeMode.explorer,
    List<String> exclude = const [],
  }) async {
    final safeCount = count.clamp(1, _maxResultsPerRequest).toInt();
    if (!await _canUseAi()) {
      final starter = buildStarterFallbackDishes(profile, safeCount);
      await _traceRecommendationRun(
        profile,
        context: 'feed_${context.name}_starter',
        requestedCount: safeCount,
        dishes: starter,
        sourceByDishId: _candidateSourceMap(starter: starter),
        note: 'ai_disabled_or_unavailable',
      );
      return starter;
    }
    List<Dish> cached = const [];
    try {
      // 1. Try Cache First
      cached = _filterExcludedDishes(
        await _firebaseService.getCachedDishes(safeCount, profile),
        exclude,
      );
      cached = prioritizeDishesForProfile(cached, profile, limit: safeCount);
      if (cached.length >= safeCount) {
        dev.log(
          "[Gemini] Served ${cached.length} from Cache!",
          name: 'GeminiService',
        );
        final result = cached.take(safeCount).toList(growable: false);
        await _traceRecommendationRun(
          profile,
          context: 'feed_${context.name}_cache_hit',
          requestedCount: safeCount,
          dishes: result,
          sourceByDishId: _candidateSourceMap(cache: result),
          note: 'cache_only',
        );
        return result;
      }

      final needed = safeCount - cached.length;
      if (needed <= 0) {
        final result = cached.take(safeCount).toList(growable: false);
        await _traceRecommendationRun(
          profile,
          context: 'feed_${context.name}_cache_fallback',
          requestedCount: safeCount,
          dishes: result,
          sourceByDishId: _candidateSourceMap(cache: result),
          note: 'cache_only',
        );
        return result;
      }
      dev.log(
        "[Gemini] Cache Miss. Fetching $needed new dishes from Cloud Function...",
        name: 'GeminiService',
      );

      // 2. Cloud Function Call
      final excludeClause = exclude.isNotEmpty
          ? 'Do NOT suggest any of these dishes: ${exclude.join(', ')}.'
          : '';
      final prompt =
          '''
$coreSystemPrompt

Generate $needed meal ideas. Mode: ${context.toString().split('.').last}. 
${_buildConstraintPrompt(profile)}
Cuisines: ${profile.cuisines.isEmpty ? 'Any' : profile.cuisines.join(', ')}.
$excludeClause
Important: Categorize with healthTags (e.g. Diabetic-Friendly, Keto, Heart-Healthy) based on ingredients.
Return JSON array matching the schema. For localName, use native name.

$safetyGuardrailsPrompt

$coreSystemPrompt
      ''';

      final schema = {
        "type": "ARRAY",
        "items": {
          "type": "OBJECT",
          "properties": {
            "name": {"type": "STRING"},
            "localName": {"type": "STRING"},
            "description": {"type": "STRING"},
            "primaryIngredient": {"type": "STRING"},
            "cuisine": {"type": "STRING"},
            "type": {
              "type": "STRING",
              "enum": ["Breakfast", "Lunch", "Dinner", "Snack"],
            },
            "macros": {
              "type": "OBJECT",
              "properties": {
                "protein": {"type": "NUMBER"},
                "carbs": {"type": "NUMBER"},
                "fat": {"type": "NUMBER"},
                "calories": {"type": "NUMBER"},
              },
            },
            "tags": {
              "type": "ARRAY",
              "items": {"type": "STRING"},
            },
            "healthTags": {
              "type": "ARRAY",
              "items": {"type": "STRING"},
            },
            "flavorProfile": {"type": "STRING"},
            "textureProfile": {"type": "STRING"},
            "glycemicIndex": {"type": "STRING"},
            "chefAdvice": {"type": "STRING"},
          },
          "required": [
            "name",
            "description",
            "cuisine",
            "type",
            "macros",
            "tags",
          ],
        },
      };

      final headers = await _getAuthHeaders();
      final complexity = _calculateComplexity(profile);
      final body = jsonEncode({
        "prompt": prompt,
        "schema": schema,
        "taskType": "feed",
        "complexity": complexity,
        "profile": _profileRoutingHint(profile),
        "config": _configForTask('feed'),
      });

      final response = await _postJson(
        'generate',
        headers: headers,
        body: body,
      );

      if (response.statusCode != 200) {
        throw Exception('Failed to generate dishes: ${response.body}');
      }

      final decoded = jsonDecode(response.body);
      if (decoded is! List) {
        throw Exception('Invalid generate response shape');
      }

      final List<Dish> newDishes = decoded
          .whereType<Map>()
          .map((d) => d.cast<String, dynamic>())
          .map((map) {
            // Handle type safely
            DishType dishType = DishType.dinner;
            try {
              dishType = DishType.values.firstWhere(
                (e) =>
                    e.toString().split('.').last.toLowerCase() ==
                    map['type'].toString().toLowerCase(),
                orElse: () => DishType.dinner,
              );
            } catch (_) {}

            final macrosMap = map['macros'] is Map
                ? (map['macros'] as Map).cast<String, dynamic>()
                : const <String, dynamic>{};

            return Dish(
              id: _uuid.v4(),
              name: _asString(map['name'], fallback: 'Dish'),
              localName: _asString(
                map['localName'],
                fallback: _asString(map['name'], fallback: 'Dish'),
              ),
              description: _asString(
                map['description'],
                fallback: 'Fresh idea for your next meal.',
              ),
              primaryIngredient: _asString(map['primaryIngredient']),
              cuisine: _asString(map['cuisine'], fallback: 'Mixed'),
              type: dishType,
              image:
                  "https://picsum.photos/400/400?random=${_uuid.v4().hashCode}", // Placeholder
              macros: Macros(
                protein: _asDouble(macrosMap['protein']),
                carbs: _asDouble(macrosMap['carbs']),
                fat: _asDouble(macrosMap['fat']),
                calories: _asDouble(macrosMap['calories']),
              ),
              ingredients: [], // Lazy load
              instructions: [], // Lazy load
              tags: _asStringList(map['tags']),
              healthTags: _asStringList(map['healthTags']),
              chefAdvice: _asString(map['chefAdvice']),
              allergens: [],
              isStaple: false,
              flavorProfile: _asString(map['flavorProfile']),
              textureProfile: _asString(map['textureProfile']),
              glycemicIndex: _asString(map['glycemicIndex']),
            );
          })
          .toList(growable: false);

      // 3. Cache (Async)
      // Note: In a production App, the Cloud Function might handle caching directly,
      // but per requirements we're ensuring "write back" happens.
      // Since our Cloud Function is just a wrapper around Gemini, we cache here.
      final filteredNewDishes = prioritizeDishesForProfile(
        _filterExcludedDishes(newDishes, exclude),
        profile,
      );
      if (filteredNewDishes.isNotEmpty) {
        await _firebaseService.cacheGeneratedDishes(filteredNewDishes);
      }

      final resolved = prioritizeDishesForProfile(
        [...cached, ...filteredNewDishes],
        profile,
        limit: safeCount,
      );
      final resolvedSources = _candidateSourceMap(
        cache: cached,
        generated: filteredNewDishes,
      );
      if (resolved.length >= safeCount) {
        final result = resolved.take(safeCount).toList(growable: false);
        await _traceRecommendationRun(
          profile,
          context: 'feed_${context.name}_resolved',
          requestedCount: safeCount,
          dishes: result,
          sourceByDishId: resolvedSources,
          note: filteredNewDishes.isEmpty ? 'cache_only' : 'cache_generated_mix',
        );
        return result;
      }
      final recovery = _buildRecoveryDishes(
        profile,
        safeCount,
        seed: resolved,
        exclude: exclude,
      );
      await _traceRecommendationRun(
        profile,
        context: 'feed_${context.name}_recovery',
        requestedCount: safeCount,
        dishes: recovery,
        sourceByDishId: _candidateSourceMap(
          starter: recovery,
          cache: cached,
          generated: filteredNewDishes,
        ),
        note: 'recovery_fill',
      );
      return recovery;
    } on TimeoutException {
      dev.log("Gemini Generation timed out", name: 'GeminiService');
      final recovery = _buildRecoveryDishes(
        profile,
        safeCount,
        seed: cached,
        exclude: exclude,
      );
      await _traceRecommendationRun(
        profile,
        context: 'feed_${context.name}_timeout_recovery',
        requestedCount: safeCount,
        dishes: recovery,
        sourceByDishId: _candidateSourceMap(starter: recovery, cache: cached),
        note: 'timeout_recovery',
      );
      return recovery;
    } catch (e) {
      dev.log("Gemini Generation Error: $e", name: 'GeminiService');
      final recovery = _buildRecoveryDishes(
        profile,
        safeCount,
        seed: cached,
        exclude: exclude,
      );
      await _traceRecommendationRun(
        profile,
        context: 'feed_${context.name}_error_recovery',
        requestedCount: safeCount,
        dishes: recovery,
        sourceByDishId: _candidateSourceMap(starter: recovery, cache: cached),
        note: 'error_recovery',
      );
      return recovery;
    }
  }

  Future<Dish> enrichDishDetails(Dish dish) async {
    if (!await _canUseAi()) {
      return dish;
    }
    try {
      final prompt =
          '''
$coreSystemPrompt

Create recipe for: ${dish.name} (${dish.description}). 
Return ingredients (with qty/category) and instructions list. 
Use minimal tokens. Return JSON.

$safetyGuardrailsPrompt

$coreSystemPrompt
      ''';

      final schema = {
        "type": "OBJECT",
        "properties": {
          "ingredients": {
            "type": "ARRAY",
            "items": {
              "type": "OBJECT",
              "properties": {
                "name": {"type": "STRING"},
                "quantity": {"type": "STRING"},
                "category": {
                  "type": "STRING",
                  "enum": ["Produce", "Protein", "Dairy", "Pantry", "Spices"],
                },
              },
            },
          },
          "instructions": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
          },
        },
        "required": ["ingredients", "instructions"],
      };

      final headers = await _getAuthHeaders();
      final body = jsonEncode({
        "prompt": prompt,
        "schema": schema,
        "taskType": "enrich",
        "complexity": "low",
        "config": _configForTask('enrich'),
      });

      final response = await _postJson(
        'generate',
        headers: headers,
        body: body,
      );

      if (response.statusCode != 200) {
        throw Exception('Failed to enrich dish: ${response.body}');
      }

      final data = jsonDecode(response.body);
      if (data is! Map<String, dynamic>) {
        throw Exception('Invalid enrich response shape');
      }

      final ingredients = _asList(data['ingredients'])
          .whereType<Map>()
          .map((i) => Ingredient.fromJson(i.cast<String, dynamic>()))
          .toList();
      final instructions = _asList(
        data['instructions'],
      ).map((e) => e.toString()).where((e) => e.isNotEmpty).toList();

      return Dish(
        id: dish.id,
        name: dish.name,
        localName: dish.localName,
        description: dish.description,
        primaryIngredient: dish.primaryIngredient,
        cuisine: dish.cuisine,
        type: dish.type,
        image: dish.image,
        macros: dish.macros,
        ingredients: ingredients,
        instructions: instructions,
        tags: dish.tags,
        healthTags: dish.healthTags,
        chefAdvice: dish.chefAdvice,
        allergens: dish.allergens,
        isStaple: dish.isStaple,
        lastEaten: dish.lastEaten,
        userNotes: dish.userNotes,
        servings: dish.servings,
        prepTime: dish.prepTime,
        matchScore: dish.matchScore,
        generatedAt: dish.generatedAt,
        flavorProfile: dish.flavorProfile,
        textureProfile: dish.textureProfile,
        glycemicIndex: dish.glycemicIndex,
      );
    } on TimeoutException {
      dev.log("Enrich Error: timed out", name: 'GeminiService');
      return dish;
    } catch (e) {
      dev.log("Enrich Error: $e", name: 'GeminiService');
      return dish;
    }
  }

  Future<SavedRecipe> parseSavedRecipe(
    SavedRecipe recipe,
    UserProfile profile,
  ) async {
    final promptSeed = [
      recipe.title.trim(),
      recipe.notes?.trim() ?? '',
      recipe.sourceUrl?.trim() ?? '',
    ].where((part) => part.isNotEmpty).join('. ');

    if (promptSeed.isEmpty) {
      return recipe.copyWith(
        parseStatus: 'failed',
        parseError: 'Add a title or note before trying to use this recipe.',
        updatedAt: DateTime.now().millisecondsSinceEpoch,
        clearParsedDish: true,
      );
    }

    if (!await _canUseAi()) {
      return recipe.copyWith(
        parseStatus: 'failed',
        parseError:
            'AI parsing is off right now. Save the recipe and turn on AI later to structure it.',
        updatedAt: DateTime.now().millisecondsSinceEpoch,
        clearParsedDish: true,
      );
    }

    try {
      final prompt =
          '''
$coreSystemPrompt

Turn this saved recipe into one structured, cookable meal for weekly planning:
$promptSeed

${_buildConstraintPrompt(profile)}
Keep it practical for home cooking and return one dish object as JSON.

$safetyGuardrailsPrompt

$coreSystemPrompt
      ''';

      final schema = {
        "type": "OBJECT",
        "properties": {
          "name": {"type": "STRING"},
          "localName": {"type": "STRING"},
          "description": {"type": "STRING"},
          "primaryIngredient": {"type": "STRING"},
          "cuisine": {"type": "STRING"},
          "type": {
            "type": "STRING",
            "enum": ["Breakfast", "Lunch", "Dinner", "Snack"],
          },
          "macros": {
            "type": "OBJECT",
            "properties": {
              "protein": {"type": "NUMBER"},
              "carbs": {"type": "NUMBER"},
              "fat": {"type": "NUMBER"},
              "calories": {"type": "NUMBER"},
            },
          },
          "tags": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
          },
          "healthTags": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
          },
          "flavorProfile": {"type": "STRING"},
          "textureProfile": {"type": "STRING"},
          "glycemicIndex": {"type": "STRING"},
          "chefAdvice": {"type": "STRING"},
        },
        "required": [
          "name",
          "description",
          "cuisine",
          "type",
          "macros",
          "tags",
        ],
      };

      final headers = await _getAuthHeaders();
      final body = jsonEncode({
        "prompt": prompt,
        "schema": schema,
        "taskType": "feed",
        "complexity": _calculateComplexity(profile),
        "profile": _profileRoutingHint(profile),
        "config": _configForTask('feed'),
      });

      final response = await _postJson(
        'generate',
        headers: headers,
        body: body,
      );
      if (response.statusCode != 200) {
        throw Exception('Failed to parse recipe: ${response.body}');
      }

      final data = jsonDecode(response.body);
      if (data is! Map<String, dynamic>) {
        throw Exception('Invalid saved recipe response shape');
      }

      DishType dishType = DishType.dinner;
      try {
        dishType = DishType.values.firstWhere(
          (value) =>
              value.toString().split('.').last.toLowerCase() ==
              data['type'].toString().toLowerCase(),
          orElse: () => DishType.dinner,
        );
      } catch (_) {}

      final macrosMap = data['macros'] is Map
          ? (data['macros'] as Map).cast<String, dynamic>()
          : const <String, dynamic>{};

      final dish = Dish(
        id: _uuid.v4(),
        name: _asString(data['name'], fallback: recipe.title),
        localName: _asString(
          data['localName'],
          fallback: _asString(data['name'], fallback: recipe.title),
        ),
        description: _asString(
          data['description'],
          fallback: 'Structured from a saved recipe.',
        ),
        primaryIngredient: _asString(data['primaryIngredient']),
        cuisine: _asString(data['cuisine'], fallback: 'Mixed'),
        type: dishType,
        image:
            "https://picsum.photos/400/400?random=${_uuid.v4().hashCode}",
        macros: Macros(
          protein: _asDouble(macrosMap['protein']),
          carbs: _asDouble(macrosMap['carbs']),
          fat: _asDouble(macrosMap['fat']),
          calories: _asDouble(macrosMap['calories']),
        ),
        ingredients: const <Ingredient>[],
        instructions: const <String>[],
        tags: _asStringList(data['tags']),
        healthTags: _asStringList(data['healthTags']),
        chefAdvice: _asString(data['chefAdvice']),
        allergens: const <Allergen>[],
        isStaple: false,
        flavorProfile: _asString(data['flavorProfile']),
        textureProfile: _asString(data['textureProfile']),
        glycemicIndex: _asString(data['glycemicIndex']),
      );

      if (!RecommendationEngine.dishPassesProfileSafety(dish, profile)) {
        return recipe.copyWith(
          parseStatus: 'failed',
          parseError:
              'This saved recipe does not match the current safety or diet settings.',
          updatedAt: DateTime.now().millisecondsSinceEpoch,
          clearParsedDish: true,
        );
      }

      return recipe.copyWith(
        parseStatus: 'parsed',
        parsedDish: dish,
        clearParseError: true,
        updatedAt: DateTime.now().millisecondsSinceEpoch,
      );
    } catch (error) {
      dev.log("Saved recipe parse error: $error", name: 'GeminiService');
      return recipe.copyWith(
        parseStatus: 'failed',
        parseError:
            'We could not turn this saved recipe into a structured meal yet.',
        updatedAt: DateTime.now().millisecondsSinceEpoch,
        clearParsedDish: true,
      );
    }
  }

  Future<String?> generateCookInstructions(
    List<DayPlan> plan,
    UserProfile profile, {
    String language = 'Hindi',
    String cookNotes = '',
  }) async {
    if (!await _canUseAi()) {
      return null;
    }
    try {
      final relevantDays = plan.where(
        (d) => d.lunch != null || d.dinner != null,
      );
      if (relevantDays.isEmpty) return null;

      final menuSummary = relevantDays
          .map((d) {
            String dayStr = "${d.day}:";
            if (d.lunch != null) {
              dayStr += " Lunch- ${d.lunch!.name} (${d.lunch!.localName}).";
            }
            if (d.dinner != null) {
              dayStr += " Dinner- ${d.dinner!.name} (${d.dinner!.localName}).";
            }
            return dayStr;
          })
          .join('\n');

      final constraints = _buildConstraintPrompt(profile);
      final normalizedLanguage = language.trim().isEmpty ? 'Hindi' : language;
      final languageInstruction = switch (normalizedLanguage) {
        'English' => 'Clear, simple English.',
        'Marathi' => 'Simple Marathi in English script.',
        _ => 'Simple Hinglish (Hindi in English script).',
      };
      final starterLine = switch (normalizedLanguage) {
        'English' => "Start immediately with \"Today's Menu\".",
        'Marathi' => "Start immediately with \"Aajcha Menu\".",
        _ => "Start immediately with \"Aaj ka Menu\".",
      };
      final notePrompt = cookNotes.trim().isEmpty
          ? ''
          : '\n- Household Modifications: ${cookNotes.trim()}\n';
      final prompt =
          '''
$coreSystemPrompt

ROLE: You are an intelligent kitchen assistant for an Indian household. Your goal is to communicate strict cooking instructions to the house help (maid/cook) in a simple, easy-to-understand language.

INPUT DATA:
- Menu: $menuSummary
- Critical Constraints: $constraints
$notePrompt

STRICT INSTRUCTIONS:
1. **No Greetings**: Do NOT use "Namaste", "Hello", etc. $starterLine
2. **Tone**: Direct, authoritative but respectful.
3. **Language**: $languageInstruction Avoid complex words.
4. If household modifications are provided, include them under a short "changes" section using short bullet points.

TASK:
1. Analyze each dish vs each constraint.
2. Generate the final message in SimpleHINGLISH.

$safetyGuardrailsPrompt

$coreSystemPrompt

EXAMPLE OUTPUT FORMAT:
"Aaj ka Menu:
Lunch: Rajma Chawal
Dinner: Bhindi Masala

Zaroori Baat:
- Rajma me soda mat dalna.
- Bhindi me kam tel use karna.
- Strictly koi nuts nahi hone chahiye."

RETURN JSON:
{
  "whatsapp_message": "The final message here"
}
      ''';

      final schema = {
        "type": "OBJECT",
        "properties": {
          "whatsapp_message": {"type": "STRING"},
        },
        "required": ["whatsapp_message"],
      };

      final headers = await _getAuthHeaders();
      final complexity = _calculateComplexity(profile);
      final body = jsonEncode({
        "prompt": prompt,
        "schema": schema,
        "taskType": "cook",
        "complexity": complexity,
        "profile": _profileRoutingHint(profile),
        "config": _configForTask('cook'),
      });

      final response = await _postJson(
        'generate',
        headers: headers,
        body: body,
      );

      if (response.statusCode != 200) return null;

      final data = jsonDecode(response.body);
      return data['whatsapp_message'] as String?;
    } catch (e) {
      dev.log("Cook Instructions Error: $e", name: 'GeminiService');
      return null;
    }
  }

  Future<List<Dish>> searchDishes(String query, {int limit = 5}) async {
    if (!await _canUseAi()) return [];
    final cleanedQuery = query.trim();
    if (cleanedQuery.isEmpty) return [];
    final topK = limit.clamp(1, 20).toInt();
    try {
      final headers = await _getAuthHeaders();
      final body = jsonEncode({
        "query": cleanedQuery,
        "topK": topK,
        "namespace": "knowledge_graph",
      });

      final response = await _postJson(
        'vectorSearch',
        headers: headers,
        body: body,
      );

      if (response.statusCode != 200) {
        throw Exception('Failed to search dishes: ${response.body}');
      }

      final data = jsonDecode(response.body);
      final matches = data['matches'] as List?;

      if (matches == null || matches.isEmpty) return [];

      // Map vector matches back to partial Dish objects
      // Note: Pinecone metadata might not have full dish details.
      // We might need to fetch full docs from Firestore if metadata is incomplete.
      // For now, assuming metadata contains enough to display a card.
      return matches.map((m) {
        final meta = m['metadata'] ?? {};
        // Helper to safely get string from metadata
        String getString(String key) => (meta[key] ?? '').toString();
        final tags = getString(
          'tags',
        ).split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList();

        return Dish(
          id: m['id'] ?? _uuid.v4(),
          name: getString('name').isEmpty ? 'Dish' : getString('name'),
          localName: getString('localName').isNotEmpty
              ? getString('localName')
              : (getString('name').isNotEmpty ? getString('name') : 'Dish'),
          description: getString('description').isNotEmpty
              ? getString('description')
              : 'Fresh idea for your next meal.',
          primaryIngredient: getString('primaryIngredient'),
          cuisine: getString('cuisine').isNotEmpty
              ? getString('cuisine')
              : 'Mixed',
          type: DishType.values.firstWhere(
            (e) =>
                e.toString().split('.').last.toLowerCase() ==
                getString('type').toLowerCase(),
            orElse: () => DishType.dinner,
          ),
          image: "https://picsum.photos/400/400?random=${m['id'].hashCode}",
          macros: Macros(
            protein: double.tryParse(getString('protein')) ?? 0,
            carbs: double.tryParse(getString('carbs')) ?? 0,
            fat: double.tryParse(getString('fat')) ?? 0,
            calories: double.tryParse(getString('calories')) ?? 0,
          ),
          ingredients: [],
          instructions: [],
          tags: tags,
          chefAdvice: getString('chefAdvice'),
          isStaple: false,
          allergens: [],
          flavorProfile: getString('flavorProfile'),
          textureProfile: getString('textureProfile'),
          glycemicIndex: getString('glycemicIndex'),
        );
      }).toList();
    } on TimeoutException {
      dev.log("Search Error: timed out", name: 'GeminiService');
      return [];
    } catch (e) {
      dev.log("Search Error: $e", name: 'GeminiService');
      return [];
    }
  }
}





