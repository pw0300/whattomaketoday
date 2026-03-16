import 'package:flutter_test/flutter_test.dart';
import 'package:tadkasync/models/models.dart';
import 'package:tadkasync/services/recommendation_engine.dart';

Dish _dish({
  required String id,
  required String name,
  required DishType type,
  String cuisine = 'North Indian',
  double calories = 280,
  double protein = 16,
  double carbs = 24,
  String? primaryIngredient,
  List<String> tags = const <String>['Vegetarian'],
  List<String> healthTags = const <String>[],
  List<Allergen> allergens = const <Allergen>[],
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
    macros: Macros(
      protein: protein,
      carbs: carbs,
      fat: 8,
      calories: calories,
    ),
    ingredients: ingredients,
    instructions: const <String>[],
    tags: tags,
    healthTags: healthTags,
    allergens: allergens,
    isStaple: false,
  );
}

UserProfile _profile({
  List<HealthCondition> conditions = const <HealthCondition>[],
  String dietaryPreference = 'Vegetarian',
  int mealsPerDay = 2,
  String spicePreference = 'Mild',
  String? glycemicMode,
  String? proteinPriority,
  String? satietyPriority,
  String? sodiumSensitivity,
  String? sweetBreakfastPreference,
  List<String> likedDishes = const <String>[],
  List<String> dislikedDishes = const <String>[],
  RecommendationSignals? recommendationSignals,
}) {
  return UserProfile(
    name: 'Tester',
    allergens: const <Allergen>[],
    allergenNotes: '',
    conditions: conditions,
    conditionNotes: '',
    cuisines: const <String>['North Indian'],
    cuisineNotes: '',
    dietaryPreference: dietaryPreference,
    customNotes: '',
    dailyTargets: Macros(protein: 90, carbs: 140, fat: 45, calories: 1700),
    isOnboarded: true,
    credits: 0,
    unlockedDishIds: const <String>[],
    mealsPerDay: mealsPerDay,
    spicePreference: spicePreference,
    glycemicMode: glycemicMode,
    proteinPriority: proteinPriority,
    satietyPriority: satietyPriority,
    sodiumSensitivity: sodiumSensitivity,
    sweetBreakfastPreference: sweetBreakfastPreference,
    likedDishes: likedDishes,
    dislikedDishes: dislikedDishes,
    recommendationSignals: recommendationSignals,
  );
}

void main() {
  test('two meal ranking removes breakfast when lunch and dinner exist', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(id: 'oats-upma', name: 'Oats Upma', type: DishType.breakfast),
        _dish(id: 'rajma', name: 'Rajma Masala', type: DishType.lunch),
        _dish(id: 'palak', name: 'Palak Paneer', type: DishType.dinner),
      ],
      _profile(mealsPerDay: 2),
    );

    expect(ranked, isNotEmpty);
    expect(ranked.any((dish) => dish.type == DishType.breakfast), isFalse);
  });

  test('explicit breakfast meal type keeps breakfast candidates available', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(id: 'oats-upma', name: 'Oats Upma', type: DishType.breakfast),
        _dish(id: 'rajma', name: 'Rajma Masala', type: DishType.lunch),
      ],
      _profile(mealsPerDay: 2),
      mealType: DishType.breakfast,
    );

    expect(ranked, hasLength(1));
    expect(ranked.first.id, 'oats-upma');
  });

  test('strict medical ranking prefers low GI dishes for diabetic profiles', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'high-carb-khichdi',
          name: 'Rice Khichdi',
          type: DishType.dinner,
          carbs: 56,
          healthTags: const <String>[],
        ),
        _dish(
          id: 'low-gi-lauki',
          name: 'Lauki Chana Dal',
          type: DishType.dinner,
          carbs: 24,
          healthTags: const <String>['Low GI', 'Diabetic-Friendly'],
        ),
      ],
      _profile(conditions: const <HealthCondition>[HealthCondition.diabetes]),
      strictMedical: true,
    );

    expect(ranked.first.id, 'low-gi-lauki');
  });

  test('tighter glycemic control and reduced sweet breakfasts favor savory options', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'sweet-oats',
          name: 'Honey Oats Bowl',
          type: DishType.breakfast,
          carbs: 42,
          tags: const <String>['Vegetarian', 'Sweet Breakfast'],
        ),
        _dish(
          id: 'moong-chilla',
          name: 'Moong Chilla',
          type: DishType.breakfast,
          protein: 18,
          carbs: 18,
          healthTags: const <String>['Low GI', 'High Protein'],
        ),
      ],
      _profile(
        mealsPerDay: 3,
        conditions: const <HealthCondition>[HealthCondition.diabetes],
        glycemicMode: 'Tighter Control',
        sweetBreakfastPreference: 'Reduce',
      ),
    );

    expect(ranked.first.id, 'moong-chilla');
  });

  test('pcos preferences boost more filling high-protein meals', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'veg-poha',
          name: 'Vegetable Poha',
          type: DishType.lunch,
          protein: 7,
          carbs: 40,
          tags: const <String>['Vegetarian', 'Light'],
        ),
        _dish(
          id: 'paneer-bowl',
          name: 'Paneer Bowl',
          type: DishType.lunch,
          protein: 24,
          carbs: 24,
          tags: const <String>['Vegetarian', 'Filling'],
          healthTags: const <String>['High Protein', 'Fiber Rich'],
        ),
      ],
      _profile(
        conditions: const <HealthCondition>[HealthCondition.pcos],
        glycemicMode: 'Balanced',
        proteinPriority: 'High',
        satietyPriority: 'High',
        sweetBreakfastPreference: 'Reduce',
      ),
    );

    expect(ranked.first.id, 'paneer-bowl');
  });

  test('low sodium preference downranks salty dishes', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'pickle-rice',
          name: 'Pickle Rice',
          type: DishType.lunch,
          tags: const <String>['Vegetarian', 'Salty'],
        ),
        _dish(
          id: 'lauki-dal',
          name: 'Lauki Dal',
          type: DishType.lunch,
          healthTags: const <String>['Low Sodium', 'Heart Friendly'],
        ),
      ],
      _profile(
        conditions: const <HealthCondition>[HealthCondition.hypertension],
        sodiumSensitivity: 'Low Sodium',
      ),
    );

    expect(ranked.first.id, 'lauki-dal');
  });

  test('ranking boosts pantry and liked-dish matches', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'tofu-stir-fry',
          name: 'Tofu Stir Fry',
          type: DishType.dinner,
          cuisine: 'Asian',
          primaryIngredient: 'Tofu',
        ),
        _dish(
          id: 'paneer-bhurji',
          name: 'Paneer Bhurji',
          type: DishType.lunch,
          primaryIngredient: 'Paneer',
          healthTags: const <String>['High Protein'],
        ),
      ],
      _profile(likedDishes: const <String>['Paneer']),
      pantryItems: <PantryItem>[
        PantryItem(id: '1', name: 'Paneer', category: 'Dairy'),
      ],
      prioritizePantry: true,
    );

    expect(ranked.first.id, 'paneer-bhurji');
  });

  test('structured recommendation signals steer ranking consistently', () {
    final ranked = RecommendationEngine.rankDishesForProfile(
      <Dish>[
        _dish(
          id: 'tofu-stir-fry',
          name: 'Tofu Stir Fry',
          type: DishType.dinner,
          cuisine: 'Asian',
          primaryIngredient: 'Tofu',
          tags: const <String>['Vegan'],
          healthTags: const <String>['High Protein'],
        ),
        _dish(
          id: 'paneer-bowl',
          name: 'Paneer Tikka Bowl',
          type: DishType.dinner,
          cuisine: 'North Indian',
          primaryIngredient: 'Paneer',
          tags: const <String>['Vegetarian'],
          healthTags: const <String>['High Protein'],
        ),
      ],
      _profile(
        recommendationSignals: const RecommendationSignals(
          positiveCuisines: <String, double>{'north indian': 2},
          positiveIngredients: <String, double>{'paneer': 3},
          positiveTags: <String, double>{'high protein': 1},
          negativeIngredients: <String, double>{'tofu': 3},
          positiveMealTypes: <String, double>{'Dinner': 1},
        ),
      ),
    );

    expect(ranked.first.id, 'paneer-bowl');
    expect(ranked.last.id, 'tofu-stir-fry');
  });

  test('splitTwoMealBudget clamps negative daily targets to zero', () {
    final budgets = RecommendationEngine.splitTwoMealBudget(-200, -40);

    expect(budgets.lunchCalories, 0);
    expect(budgets.dinnerCalories, 0);
    expect(budgets.lunchProtein, 0);
    expect(budgets.dinnerProtein, 0);
  });
}

