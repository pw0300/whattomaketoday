import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/services/local_store.dart';

class _MemorySecureStore implements SecureKeyValueStore {
  final Map<String, String?> _data = {};

  @override
  Future<void> write({required String key, required String? value}) async {
    _data[key] = value;
  }

  @override
  Future<String?> read({required String key}) async => _data[key];

  @override
  Future<void> delete({required String key}) async {
    _data.remove(key);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  UserProfile sampleProfile() {
    return UserProfile(
      name: 'Tester',
      allergens: const [Allergen.dairy],
      allergenNotes: 'No dairy',
      conditions: const [HealthCondition.diabetes],
      conditionNotes: 'Type 2',
      cuisines: const ['North Indian'],
      cuisineNotes: 'Low spice',
      dietaryPreference: 'Vegetarian',
      customNotes: 'Hospital profile',
      dailyTargets: Macros(protein: 90, carbs: 130, fat: 45, calories: 1650),
      isOnboarded: true,
      credits: 0,
      unlockedDishIds: const [],
    );
  }

  test('migrates sensitive keys from SharedPreferences to secure storage', () async {
    final legacyProfile = jsonEncode(sampleProfile().toJson());
    final legacyReminders = jsonEncode(ReminderSettings.defaults().toJson());
    SharedPreferences.setMockInitialValues({
      'tadka_profile': legacyProfile,
      'tadka_reminders': legacyReminders,
      'tadka_pantry': '[]',
    });

    final prefs = await SharedPreferences.getInstance();
    final secure = _MemorySecureStore();
    final store = LocalStore(prefs, secure);

    final profile = await store.loadProfile();
    final reminders = await store.loadReminderSettings();

    expect(profile?.name, 'Tester');
    expect(reminders.mealRemindersEnabled, true);
    expect(await secure.read(key: 'tadka_profile'), legacyProfile);
    expect(await secure.read(key: 'tadka_reminders'), legacyReminders);
    expect(prefs.getString('tadka_profile'), isNull);
    expect(prefs.getString('tadka_reminders'), isNull);
    expect(prefs.getString('tadka_pantry'), '[]');
  });

  test('wipe methods clear sensitive data and full app data', () async {
    SharedPreferences.setMockInitialValues({
      'tadka_pantry': '[1]',
      'tadka_plan': '[2]',
      'intro_seen': true,
      'daily_list_ready_seen': true,
    });
    final prefs = await SharedPreferences.getInstance();
    final secure = _MemorySecureStore();
    final store = LocalStore(prefs, secure);

    await store.saveProfile(sampleProfile());
    await store.saveReminderSettings(ReminderSettings.defaults());

    await store.wipeSensitiveData();
    expect(await secure.read(key: 'tadka_profile'), isNull);
    expect(await secure.read(key: 'tadka_reminders'), isNull);
    expect(prefs.getString('tadka_pantry'), '[1]');

    await store.wipeAllAppData();
    expect(prefs.getString('tadka_pantry'), isNull);
    expect(prefs.getString('tadka_plan'), isNull);
    expect(prefs.getBool('intro_seen'), isNull);
    expect(prefs.getBool('daily_list_ready_seen'), isNull);
  });
}
