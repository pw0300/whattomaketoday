import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/services/local_store.dart';
import 'package:tadkasync/state/app_state.dart';

class _MemorySecureStore implements SecureKeyValueStore {
  final Map<String, String?> _data = <String, String?>{};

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

Dish _dish({
  required String id,
  required String name,
  required DishType type,
  String cuisine = 'North Indian',
  String? primaryIngredient,
  List<Ingredient> ingredients = const <Ingredient>[],
}) {
  return Dish(
    id: id,
    name: name,
    localName: name,
    description: '$name description',
    primaryIngredient: primaryIngredient,
    cuisine: cuisine,
    type: type,
    image: 'https://example.com/$id.png',
    macros: Macros(protein: 12, carbs: 20, fat: 8, calories: 220),
    ingredients: ingredients,
    instructions: const <String>[],
    tags: const <String>['Vegetarian'],
    allergens: const <Allergen>[],
    isStaple: false,
  );
}

Future<AppState> _createAppState() async {
  SharedPreferences.setMockInitialValues(<String, Object>{});
  final prefs = await SharedPreferences.getInstance();
  final appState = AppState(LocalStore(prefs, _MemorySecureStore()));
  await appState.load();
  return appState;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('autoFillMealPlan uses fallback dishes and preserves variety', () async {
    final appState = await _createAppState();
    final changed = await appState.autoFillMealPlan(
      preferredDishes: <Dish>[
        _dish(
          id: 'paneer-bhurji',
          name: 'Paneer Bhurji',
          type: DishType.lunch,
          primaryIngredient: 'Paneer',
        ),
      ],
      fallbackDishes: <Dish>[
        _dish(
          id: 'rajma-masala',
          name: 'Rajma Masala',
          type: DishType.lunch,
          primaryIngredient: 'Rajma',
        ),
        _dish(
          id: 'khichdi',
          name: 'Moong Dal Khichdi',
          type: DishType.dinner,
          primaryIngredient: 'Moong Dal',
        ),
        _dish(
          id: 'palak-paneer',
          name: 'Palak Paneer',
          type: DishType.dinner,
          primaryIngredient: 'Paneer',
        ),
      ],
    );

    final plannedNames = appState.mealPlan
        .expand((day) => <String?>[day.lunch?.localName, day.dinner?.localName])
        .whereType<String>()
        .toList(growable: false);

    expect(changed, isTrue);
    expect(appState.mealPlan.every((day) => day.lunch != null), isTrue);
    expect(appState.mealPlan.every((day) => day.dinner != null), isTrue);
    expect(plannedNames.toSet().length, greaterThan(1));
  });

  test(
    'derivedShoppingList builds items from ingredients and primary ingredients',
    () async {
      final appState = await _createAppState();
      await appState.updateDayPlan(
        0,
        DayPlan(
          day: 'Monday',
          lunch: _dish(
            id: 'palak-paneer',
            name: 'Palak Paneer',
            type: DishType.lunch,
            primaryIngredient: 'Paneer',
            ingredients: <Ingredient>[
              Ingredient(
                name: 'Spinach',
                quantity: '2 cups',
                category: IngredientCategory.produce,
              ),
            ],
          ),
          dinner: _dish(
            id: 'rajma-masala',
            name: 'Rajma Masala',
            type: DishType.dinner,
            primaryIngredient: 'Rajma',
          ),
        ),
      );

      final items = appState.derivedShoppingList;
      final itemNames = items.map((item) => item.name).toSet();

      expect(itemNames, contains('Spinach'));
      expect(itemNames, contains('Rajma'));
      expect(
        items.any(
          (item) =>
              item.name == 'Spinach' &&
              item.category == IngredientCategory.produce,
        ),
        isTrue,
      );
      expect(
        items.any(
          (item) =>
              item.name == 'Rajma' &&
              item.category == IngredientCategory.protein,
        ),
        isTrue,
      );
    },
  );

  test('saved recipe inbox supports add, update, and remove', () async {
    final appState = await _createAppState();
    const recipe = SavedRecipe(
      id: 'saved_1',
      title: 'Paneer reel idea',
      sourceType: 'url',
      sourceUrl: 'https://example.com/paneer-reel',
      notes: 'Friday dinner',
      createdAt: 1,
      updatedAt: 1,
      parseStatus: 'draft',
    );

    await appState.addSavedRecipe(recipe);
    expect(appState.savedRecipes, hasLength(1));
    expect(appState.savedRecipes.first.title, 'Paneer reel idea');

    final updated = recipe.copyWith(
      parseStatus: 'parsed',
      parsedDish: _dish(
        id: 'paneer-bhurji',
        name: 'Paneer Bhurji',
        type: DishType.dinner,
      ),
      clearParseError: true,
    );
    await appState.updateSavedRecipe(updated);
    expect(appState.savedRecipes.first.parseStatus, 'parsed');
    expect(appState.savedRecipes.first.parsedDish?.id, 'paneer-bhurji');

    await appState.removeSavedRecipe(recipe.id);
    expect(appState.savedRecipes, isEmpty);
  });
}
