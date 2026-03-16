import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:uuid/uuid.dart';
import '../models/models.dart';
import '../services/home_widget_service.dart';
import '../services/local_store.dart';
import '../services/recommendation_engine.dart';
import '../services/recommendation_feedback_service.dart';
import '../services/recommendation_trace_service.dart';

class AppState extends ChangeNotifier {
  final LocalStore _store;
  final Uuid _uuid = const Uuid();

  bool isLoaded = false;
  UserProfile? profile;
  List<ShoppingItem> shoppingList = [];
  List<PantryItem> pantry = [];
  List<DayPlan> mealPlan = [];
  List<Dish> cachedDishes = [];
  List<Dish> approvedDishes = [];
  List<SavedRecipe> savedRecipes = [];
  ReminderSettings reminderSettings = ReminderSettings.defaults();

  AppState(this._store);

  Future<void> load() async {
    final profileFuture = _store.loadProfile();
    final reminderSettingsFuture = _store.loadReminderSettings();
    shoppingList = _store.loadShoppingItems();
    pantry = _store.loadPantryItems();
    mealPlan = _store.loadMealPlan();
    cachedDishes = _store.loadCachedDishes();
    approvedDishes = _store.loadApprovedDishes();
    savedRecipes = _store.loadSavedRecipes();
    profile = await profileFuture;
    reminderSettings = await reminderSettingsFuture;
    if (mealPlan.isEmpty) {
      mealPlan = _defaultPlan();
    }
    unawaited(
      Future<void>.delayed(const Duration(seconds: 2), () {
        _refreshWidgets();
      }),
    );
    isLoaded = true;
    notifyListeners();
  }

  Future<void> setProfile(UserProfile updated) async {
    profile = updated;
    await _store.saveProfile(updated);
    notifyListeners();
  }

  Future<void> updateReminderSettings(ReminderSettings updated) async {
    reminderSettings = updated;
    await _store.saveReminderSettings(updated);
    notifyListeners();
  }

  Future<void> setShoppingList(List<ShoppingItem> items) async {
    shoppingList = items;
    await _store.saveShoppingItems(items);
    _refreshWidgets();
    notifyListeners();
  }

  Future<void> addShoppingItem(
    String name, [
    IngredientCategory? category,
  ]) async {
    final item = ShoppingItem(
      id: _uuid.v4(),
      name: name,
      category: category ?? IngredientCategory.pantry,
    );
    shoppingList = [...shoppingList, item];
    await _store.saveShoppingItems(shoppingList);
    _refreshWidgets();
    notifyListeners();
  }

  Future<void> toggleShoppingItem(String id) async {
    shoppingList = shoppingList
        .map(
          (item) =>
              item.id == id ? item.copyWith(isChecked: !item.isChecked) : item,
        )
        .toList();
    await _store.saveShoppingItems(shoppingList);
    _refreshWidgets();
    notifyListeners();
  }

  Future<void> removeShoppingItem(String id) async {
    shoppingList = shoppingList.where((item) => item.id != id).toList();
    await _store.saveShoppingItems(shoppingList);
    _refreshWidgets();
    notifyListeners();
  }

  Future<void> restoreShoppingItem(ShoppingItem item, {int? index}) async {
    if (shoppingList.any((existing) => existing.id == item.id)) return;
    final next = [...shoppingList];
    if (index != null && index >= 0 && index <= next.length) {
      next.insert(index, item);
    } else {
      next.add(item);
    }
    shoppingList = next;
    await _store.saveShoppingItems(shoppingList);
    _refreshWidgets();
    notifyListeners();
  }

  Future<void> setPantry(List<PantryItem> items) async {
    pantry = items;
    await _store.savePantryItems(items);
    notifyListeners();
  }

  Future<void> addPantryItem(PantryItem item) async {
    pantry = [...pantry, item];
    await _store.savePantryItems(pantry);
    notifyListeners();
  }

  Future<void> updatePantryItem(PantryItem updated) async {
    pantry = pantry
        .map((item) => item.id == updated.id ? updated : item)
        .toList();
    await _store.savePantryItems(pantry);
    notifyListeners();
  }

  Future<void> removePantryItem(String id) async {
    pantry = pantry.where((item) => item.id != id).toList();
    await _store.savePantryItems(pantry);
    notifyListeners();
  }

  Future<void> setMealPlan(
    List<DayPlan> plan, {
    bool refreshWidgets = true,
    bool notify = true,
  }) async {
    final previousPlan = mealPlan;
    final updatedProfile = _applyPlanFeedback(previousPlan, plan);
    mealPlan = plan;
    profile = updatedProfile;
    await _store.saveMealPlan(plan);
    if (updatedProfile != null) {
      await _store.saveProfile(updatedProfile);
    }
    unawaited(
      RecommendationTraceService.instance.recordPlanChanges(previousPlan, plan),
    );
    if (refreshWidgets) {
      _refreshWidgets();
    }
    if (notify) {
      notifyListeners();
    }
  }

  bool get hasPlannedMeals =>
      mealPlan.any((day) => day.lunch != null || day.dinner != null);

  Future<void> updateDayPlan(int index, DayPlan updated) async {
    if (index < 0 || index >= mealPlan.length) return;
    final next = [...mealPlan];
    next[index] = updated;
    await setMealPlan(next);
  }

  Future<bool> autoFillMealPlan({
    required List<Dish> preferredDishes,
    List<Dish> fallbackDishes = const <Dish>[],
    bool overwriteExisting = false,
    bool refreshWidgets = true,
    bool notify = true,
  }) async {
    final nextPlan = _buildMealPlan(
      basePlan: mealPlan,
      preferredDishes: preferredDishes,
      fallbackDishes: fallbackDishes,
      overwriteExisting: overwriteExisting,
    );
    if (_sameMealPlan(mealPlan, nextPlan)) {
      return false;
    }
    await setMealPlan(
      nextPlan,
      refreshWidgets: refreshWidgets,
      notify: notify,
    );
    return true;
  }

  Future<bool> seedMealPlanFromDishes(
    List<Dish> dishes, {
    bool refreshWidgets = true,
    bool notify = true,
  }) {
    return autoFillMealPlan(
      preferredDishes: dishes,
      fallbackDishes: cachedDishes,
      overwriteExisting: false,
      refreshWidgets: refreshWidgets,
      notify: notify,
    );
  }

  Future<void> cacheDishes(List<Dish> dishes) async {
    cachedDishes = dishes;
    await _store.saveCachedDishes(dishes);
  }

  Future<void> setApprovedDishes(List<Dish> dishes) async {
    approvedDishes = dishes;
    await _store.saveApprovedDishes(dishes);
    notifyListeners();
  }

  Future<void> setSavedRecipes(List<SavedRecipe> recipes) async {
    savedRecipes = recipes;
    await _store.saveSavedRecipes(recipes);
    notifyListeners();
  }

  Future<void> addSavedRecipe(SavedRecipe recipe) async {
    savedRecipes = [recipe, ...savedRecipes];
    await _store.saveSavedRecipes(savedRecipes);
    notifyListeners();
  }

  Future<void> updateSavedRecipe(SavedRecipe recipe) async {
    savedRecipes = savedRecipes
        .map((current) => current.id == recipe.id ? recipe : current)
        .toList(growable: false);
    await _store.saveSavedRecipes(savedRecipes);
    notifyListeners();
  }

  Future<void> removeSavedRecipe(String recipeId) async {
    savedRecipes = savedRecipes
        .where((recipe) => recipe.id != recipeId)
        .toList(growable: false);
    await _store.saveSavedRecipes(savedRecipes);
    notifyListeners();
  }

  Future<void> addApprovedDish(Dish dish) async {
    final normalizedName = dish.name.trim().toLowerCase();
    final exists = approvedDishes.any(
      (existing) =>
          existing.id == dish.id ||
          existing.name.trim().toLowerCase() == normalizedName,
    );
    if (!exists) {
      approvedDishes = [...approvedDishes, dish];
      await _store.saveApprovedDishes(approvedDishes);
    }
    await applyRecommendationOutcome(dish, 'liked', notify: false);
    notifyListeners();
  }

  Future<void> removeApprovedDish(String id) async {
    approvedDishes = approvedDishes.where((dish) => dish.id != id).toList();
    await _store.saveApprovedDishes(approvedDishes);
    notifyListeners();
  }

  Future<UserProfile?> applyRecommendationOutcome(
    Dish dish,
    String outcome, {
    bool notify = true,
  }) async {
    final current = profile;
    if (current == null) {
      return null;
    }
    final updated = applyRecommendationOutcomeToProfile(current, dish, outcome);
    profile = updated;
    await _store.saveProfile(updated);
    if (notify) {
      notifyListeners();
    }
    return updated;
  }

  Future<void> wipeAllLocalData() async {
    await _store.wipeAllAppData();
    profile = null;
    shoppingList = [];
    pantry = [];
    mealPlan = _defaultPlan();
    cachedDishes = [];
    approvedDishes = [];
    reminderSettings = ReminderSettings.defaults();
    isLoaded = true;
    notifyListeners();
  }

  List<ShoppingItem> get derivedShoppingList =>
      _buildShoppingItemsFromPlan(mealPlan);

  List<DayPlan> _defaultPlan() {
    const days = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    return days
        .map((day) => DayPlan(day: day, lunch: null, dinner: null))
        .toList();
  }

  List<DayPlan> _buildMealPlan({
    required List<DayPlan> basePlan,
    required List<Dish> preferredDishes,
    required List<Dish> fallbackDishes,
    required bool overwriteExisting,
  }) {
    final recommendationCandidates = <RecommendationCandidate>[
      for (final dish in preferredDishes)
        RecommendationCandidate(
          dish: dish,
          source: RecommendationSource.approved,
        ),
      for (final dish in fallbackDishes)
        RecommendationCandidate(
          dish: dish,
          source: dish.id.startsWith('starter-')
              ? RecommendationSource.starter
              : RecommendationSource.cached,
        ),
    ].where((candidate) {
      final type = candidate.dish.type;
      return type != DishType.breakfast && type != DishType.snack;
    }).toList(growable: false);
    if (recommendationCandidates.isEmpty) {
      return basePlan;
    }

    final preferredIds = preferredDishes.map((dish) => dish.id).toSet();
    final order = <String, int>{};
    for (var i = 0; i < recommendationCandidates.length; i++) {
      order.putIfAbsent(recommendationCandidates[i].dish.id, () => i);
    }

    final usageCounts = <String, int>{};
    final primaryIngredientUsage = <String, int>{};
    final recentKeys = <String>[];
    final recentCuisines = <String>[];
    final resolvedProfile = profile;
    final strictMedical = resolvedProfile?.strictMedical ?? false;

    void trackDish(Dish? dish) {
      if (dish == null) return;
      final key = _dishKey(dish);
      usageCounts[key] = (usageCounts[key] ?? 0) + 1;
      recentKeys.add(key);
      if (recentKeys.length > 4) {
        recentKeys.removeAt(0);
      }

      final cuisine = dish.cuisine.trim().toLowerCase();
      if (cuisine.isNotEmpty) {
        recentCuisines.add(cuisine);
        if (recentCuisines.length > 4) {
          recentCuisines.removeAt(0);
        }
      }

      final primaryIngredient = (dish.primaryIngredient ?? '').trim().toLowerCase();
      if (primaryIngredient.isNotEmpty) {
        primaryIngredientUsage[primaryIngredient] =
            (primaryIngredientUsage[primaryIngredient] ?? 0) + 1;
      }
    }

    RecommendationCandidate? chooseCandidate({
      required DishType mealType,
      Set<String> blockedKeys = const <String>{},
      required double remainingCalories,
      required double remainingProtein,
      required bool proteinOverage,
    }) {
      final picked = RecommendationEngine.pickCandidateForPlan(
        recommendationCandidates,
        resolvedProfile,
        mealType: mealType,
        recentKeys: recentKeys,
        recentCuisines: recentCuisines,
        excludeKeys: blockedKeys.toList(growable: false),
        usageCounts: usageCounts,
        preferredIds: preferredIds,
        order: order,
        pantryItems: pantry,
        remainingCalories: remainingCalories,
        remainingProtein: remainingProtein,
        proteinOverage: proteinOverage,
        prioritizePantry: true,
        strictMedical: strictMedical,
        weeklyDishUsage: usageCounts,
        weeklyPrimaryIngredientUsage: primaryIngredientUsage,
      );
      if (picked != null) {
        trackDish(picked.dish);
      }
      return picked;
    }

    return basePlan.map((day) {
      Dish? lunch = overwriteExisting ? null : day.lunch;
      Dish? dinner = overwriteExisting ? null : day.dinner;

      var remainingCalories = resolvedProfile?.dailyTargets.calories ?? 0;
      var remainingProtein = resolvedProfile?.dailyTargets.protein ?? 0;

      if (dinner != null) {
        remainingCalories -= dinner.macros.calories;
        remainingProtein -= dinner.macros.protein;
      }
      if (lunch != null) {
        remainingCalories -= lunch.macros.calories;
        remainingProtein -= lunch.macros.protein;
        trackDish(lunch);
      }

      final blockedForLunch = dinner == null
          ? const <String>{}
          : <String>{_dishKey(dinner)};
      final budgets = RecommendationEngine.splitTwoMealBudget(
        remainingCalories,
        remainingProtein,
      );

      lunch ??= chooseCandidate(
        mealType: DishType.lunch,
        blockedKeys: blockedForLunch,
        remainingCalories: budgets.lunchCalories,
        remainingProtein: budgets.lunchProtein,
        proteinOverage: remainingProtein <= 0,
      )?.dish;
      if (lunch != null && day.lunch == null) {
        remainingCalories -= lunch.macros.calories;
        remainingProtein -= lunch.macros.protein;
      }

      if (dinner != null) {
        trackDish(dinner);
      }

      dinner ??= chooseCandidate(
        mealType: DishType.dinner,
        blockedKeys: lunch == null ? const <String>{} : <String>{_dishKey(lunch)},
        remainingCalories: remainingCalories,
        remainingProtein: remainingProtein,
        proteinOverage: remainingProtein <= 0,
      )?.dish;

      return DayPlan(
        day: day.day,
        lunch: lunch,
        dinner: dinner,
        isLocked: day.isLocked,
      );
    }).toList(growable: false);
  }

  String _dishKey(Dish dish) {
    return dish.localName.trim().toLowerCase().isNotEmpty
        ? dish.localName.trim().toLowerCase()
        : dish.name.trim().toLowerCase();
  }

  bool _sameMealPlan(List<DayPlan> left, List<DayPlan> right) {
    if (left.length != right.length) return false;
    for (var i = 0; i < left.length; i++) {
      if (left[i].day != right[i].day) return false;
      if (left[i].lunch?.id != right[i].lunch?.id) return false;
      if (left[i].dinner?.id != right[i].dinner?.id) return false;
    }
    return true;
  }

  UserProfile? _applyPlanFeedback(List<DayPlan> previousPlan, List<DayPlan> nextPlan) {
    final current = profile;
    if (current == null) {
      return null;
    }

    final previousCounts = _countPlannedDishes(previousPlan);
    final nextCounts = _countPlannedDishes(nextPlan);
    var updated = current;

    nextCounts.forEach((key, dishes) {
      final previous = previousCounts[key] ?? const <Dish>[];
      if (dishes.length <= previous.length) {
        return;
      }
      for (var index = previous.length; index < dishes.length; index++) {
        updated = applyRecommendationOutcomeToProfile(updated, dishes[index], 'planned');
      }
    });

    previousCounts.forEach((key, dishes) {
      final next = nextCounts[key] ?? const <Dish>[];
      if (dishes.length <= next.length) {
        return;
      }
      for (var index = next.length; index < dishes.length; index++) {
        updated = applyRecommendationOutcomeToProfile(
          updated,
          dishes[index],
          'removed_from_plan',
        );
      }
    });

    return updated;
  }

  Map<String, List<Dish>> _countPlannedDishes(List<DayPlan> plan) {
    final counts = <String, List<Dish>>{};
    for (final day in plan) {
      for (final dish in <Dish?>[day.lunch, day.dinner]) {
        if (dish == null) continue;
        final key = dish.id.trim().isNotEmpty ? dish.id.trim() : _dishKey(dish);
        counts.putIfAbsent(key, () => <Dish>[]).add(dish);
      }
    }
    return counts;
  }
  List<ShoppingItem> _buildShoppingItemsFromPlan(List<DayPlan> plan) {
    final byKey = <String, ShoppingItem>{};

    void addItem(String name, IngredientCategory category) {
      final trimmed = name.trim();
      if (trimmed.isEmpty) return;
      final key = '${category.name}:${trimmed.toLowerCase()}';
      byKey.putIfAbsent(
        key,
        () => ShoppingItem(
          id: 'generated-$key',
          name: trimmed,
          category: category,
        ),
      );
    }

    for (final day in plan) {
      for (final dish in <Dish?>[day.lunch, day.dinner]) {
        if (dish == null) continue;
        if (dish.ingredients.isNotEmpty) {
          for (final ingredient in dish.ingredients) {
            addItem(ingredient.name, ingredient.category);
          }
          continue;
        }
        final primaryIngredient = dish.primaryIngredient?.trim();
        if (primaryIngredient != null && primaryIngredient.isNotEmpty) {
          addItem(
            primaryIngredient,
            _guessIngredientCategory(primaryIngredient),
          );
        }
      }
    }

    final generated = byKey.values.toList(growable: false);
    generated.sort((left, right) {
      final categoryCompare = left.category.index.compareTo(
        right.category.index,
      );
      if (categoryCompare != 0) return categoryCompare;
      return left.name.toLowerCase().compareTo(right.name.toLowerCase());
    });
    return generated;
  }

  IngredientCategory _guessIngredientCategory(String ingredient) {
    final normalized = ingredient.trim().toLowerCase();
    const pantryKeywords = <String>{
      'rice',
      'oats',
      'flour',
      'atta',
      'quinoa',
      'pasta',
      'bread',
    };
    const dairyKeywords = <String>{
      'paneer',
      'milk',
      'curd',
      'yogurt',
      'cheese',
      'ghee',
      'butter',
    };
    const proteinKeywords = <String>{
      'dal',
      'lentil',
      'chickpea',
      'chana',
      'rajma',
      'bean',
      'tofu',
      'egg',
      'chicken',
      'fish',
      'mutton',
      'paneer',
    };
    const spiceKeywords = <String>{
      'masala',
      'turmeric',
      'cumin',
      'coriander',
      'chilli',
      'pepper',
      'garam',
      'spice',
    };

    if (spiceKeywords.any(normalized.contains)) {
      return IngredientCategory.spices;
    }
    if (dairyKeywords.any(normalized.contains)) {
      return IngredientCategory.dairy;
    }
    if (proteinKeywords.any(normalized.contains)) {
      return IngredientCategory.protein;
    }
    if (pantryKeywords.any(normalized.contains)) {
      return IngredientCategory.pantry;
    }
    return IngredientCategory.produce;
  }

  void _refreshWidgets() {
    final effectiveShopping = shoppingList.isNotEmpty
        ? shoppingList
        : derivedShoppingList;
    unawaited(
      HomeWidgetService.updateWidgets(
        plan: mealPlan,
        shopping: effectiveShopping,
      ).catchError((Object error) {
        debugPrint('Home widget update failed: $error');
      }),
    );
  }
}








