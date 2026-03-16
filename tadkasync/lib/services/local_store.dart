import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';

abstract class SecureKeyValueStore {
  Future<void> write({required String key, required String? value});
  Future<String?> read({required String key});
  Future<void> delete({required String key});
}

class FlutterSecureKeyValueStore implements SecureKeyValueStore {
  final FlutterSecureStorage _storage;

  FlutterSecureKeyValueStore(this._storage);

  @override
  Future<void> write({required String key, required String? value}) =>
      _storage.write(key: key, value: value);

  @override
  Future<String?> read({required String key}) => _storage.read(key: key);

  @override
  Future<void> delete({required String key}) => _storage.delete(key: key);
}

class LocalStore {
  static const _profileKey = 'tadka_profile';
  static const _shoppingKey = 'tadka_shopping';
  static const _pantryKey = 'tadka_pantry';
  static const _planKey = 'tadka_plan';
  static const _cachedDishesKey = 'tadka_cached_dishes';
  static const _approvedDishesKey = 'tadka_approved_dishes';
  static const _savedRecipesKey = 'tadka_saved_recipes';
  static const _remindersKey = 'tadka_reminders';
  static const _consentKey = 'tadka_consent';
  static const _syncOutboxKey = 'tadka_sync_outbox';
  static const _introSeenKey = 'intro_seen';
  static const _dailyListReadyKey = 'daily_list_ready_seen';
  static const _cachedDishesSchemaVersion = 2;
  static const Duration _cachedDishesTtl = Duration(hours: 12);

  final SharedPreferences _prefs;
  final SecureKeyValueStore _secureStore;

  LocalStore(this._prefs, [SecureKeyValueStore? secureStore])
    : _secureStore =
          secureStore ??
          FlutterSecureKeyValueStore(const FlutterSecureStorage());

  static Future<LocalStore> create() async {
    final prefs = await SharedPreferences.getInstance();
    return LocalStore(prefs);
  }

  bool loadIntroSeenFlag() {
    return _prefs.getBool(_introSeenKey) ?? false;
  }

  Future<void> saveProfile(UserProfile profile) async {
    await _secureStore.write(key: _profileKey, value: jsonEncode(profile.toJson()));
  }

  Future<UserProfile?> loadProfile() async {
    final raw = await _readSensitiveKey(_profileKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      return UserProfile.fromJson(jsonDecode(raw));
    } catch (_) {
      return null;
    }
  }

  Future<void> saveShoppingItems(List<ShoppingItem> items) async {
    final data = items.map((e) => e.toJson()).toList();
    await _prefs.setString(_shoppingKey, jsonEncode(data));
  }

  List<ShoppingItem> loadShoppingItems() {
    final raw = _prefs.getString(_shoppingKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => ShoppingItem.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> savePantryItems(List<PantryItem> items) async {
    final data = items.map((e) => e.toJson()).toList();
    await _prefs.setString(_pantryKey, jsonEncode(data));
  }

  List<PantryItem> loadPantryItems() {
    final raw = _prefs.getString(_pantryKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => PantryItem.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveMealPlan(List<DayPlan> plan) async {
    final data = plan.map((e) => e.toJson()).toList();
    await _prefs.setString(_planKey, jsonEncode(data));
  }

  List<DayPlan> loadMealPlan() {
    final raw = _prefs.getString(_planKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => DayPlan.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveCachedDishes(List<Dish> dishes) async {
    final nowMs = DateTime.now().millisecondsSinceEpoch;
    final data = dishes.map((e) => e.toJson()).toList();
    final payload = <String, dynamic>{
      'version': _cachedDishesSchemaVersion,
      'savedAt': nowMs,
      'items': data,
    };
    await _prefs.setString(_cachedDishesKey, jsonEncode(payload));
  }

  List<Dish> loadCachedDishes() {
    final raw = _prefs.getString(_cachedDishesKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List<dynamic>) {
        // Backward compatibility for legacy payloads.
        return decoded
            .map((e) => Dish.fromJson(e as Map<String, dynamic>))
            .toList();
      }
      if (decoded is! Map<String, dynamic>) return [];
      final version = decoded['version'] as int?;
      if (version != _cachedDishesSchemaVersion) return [];
      final savedAt = decoded['savedAt'] as int?;
      if (savedAt == null) return [];
      final age = DateTime.now().millisecondsSinceEpoch - savedAt;
      if (age > _cachedDishesTtl.inMilliseconds) {
        return [];
      }
      final list = decoded['items'] as List<dynamic>? ?? const <dynamic>[];
      return list
          .map((e) => Dish.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveApprovedDishes(List<Dish> dishes) async {
    final data = dishes.map((e) => e.toJson()).toList();
    await _prefs.setString(_approvedDishesKey, jsonEncode(data));
  }

  List<Dish> loadApprovedDishes() {
    final raw = _prefs.getString(_approvedDishesKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => Dish.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveSavedRecipes(List<SavedRecipe> recipes) async {
    final data = recipes.map((recipe) => recipe.toJson()).toList();
    await _prefs.setString(_savedRecipesKey, jsonEncode(data));
  }

  List<SavedRecipe> loadSavedRecipes() {
    final raw = _prefs.getString(_savedRecipesKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((entry) => SavedRecipe.fromJson(entry as Map<String, dynamic>))
          .toList(growable: false);
    } catch (_) {
      return [];
    }
  }

  Future<List<Map<String, dynamic>>> loadSyncOutbox() async {
    final raw = _prefs.getString(_syncOutboxKey);
    if (raw == null || raw.isEmpty) return <Map<String, dynamic>>[];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list.whereType<Map>().map((e) => e.cast<String, dynamic>()).toList();
    } catch (_) {
      return <Map<String, dynamic>>[];
    }
  }

  Future<void> saveSyncOutbox(List<Map<String, dynamic>> tasks) async {
    await _prefs.setString(_syncOutboxKey, jsonEncode(tasks));
  }

  Future<void> saveReminderSettings(ReminderSettings settings) async {
    await _secureStore.write(
      key: _remindersKey,
      value: jsonEncode(settings.toJson()),
    );
  }

  Future<ReminderSettings> loadReminderSettings() async {
    final raw = await _readSensitiveKey(_remindersKey);
    if (raw == null || raw.isEmpty) return ReminderSettings.defaults();
    try {
      return ReminderSettings.fromJson(jsonDecode(raw));
    } catch (_) {
      return ReminderSettings.defaults();
    }
  }

  Future<void> wipeSensitiveData() async {
    await _secureStore.delete(key: _profileKey);
    await _secureStore.delete(key: _remindersKey);
    await _prefs.remove(_profileKey);
    await _prefs.remove(_remindersKey);
  }

  Future<void> wipeAllAppData() async {
    await wipeSensitiveData();
    final keys = _prefs.getKeys();
    for (final key in keys) {
      if (key.startsWith('tadka_') || key.startsWith('tadkasync_')) {
        await _prefs.remove(key);
      }
    }
    await _prefs.remove(_consentKey);
    await _prefs.remove(_introSeenKey);
    await _prefs.remove(_dailyListReadyKey);
  }

  Future<String?> _readSensitiveKey(String key) async {
    final secureValue = await _secureStore.read(key: key);
    if (secureValue != null && secureValue.isNotEmpty) {
      return secureValue;
    }

    final legacyValue = _prefs.getString(key);
    if (legacyValue != null && legacyValue.isNotEmpty) {
      await _secureStore.write(key: key, value: legacyValue);
      await _prefs.remove(key);
      return legacyValue;
    }

    return null;
  }
}

