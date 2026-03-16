import '../models/models.dart';
import '../services/recommendation_engine.dart';

final List<Dish> _starterDishes = <Dish>[
  Dish(
    id: 'starter-veg-khichdi',
    name: 'Moong Dal Khichdi',
    localName: 'Moong Dal Khichdi',
    description: 'Comforting one-pot rice and lentil meal with mild spices.',
    primaryIngredient: 'Moong Dal',
    cuisine: 'North Indian',
    type: DishType.dinner,
    image: 'https://picsum.photos/400/400?random=201',
    macros: Macros(protein: 14, carbs: 58, fat: 10, calories: 380),
    ingredients: const [],
    instructions: const [],
    tags: const ['Comfort', 'Vegetarian'],
    healthTags: const ['Gentle'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-veg-paneer-bhurji',
    name: 'Paneer Bhurji',
    localName: 'Paneer Bhurji',
    description: 'Crumbled paneer sauteed with tomatoes and light masala.',
    primaryIngredient: 'Paneer',
    cuisine: 'North Indian',
    type: DishType.lunch,
    image: 'https://picsum.photos/400/400?random=202',
    macros: Macros(protein: 24, carbs: 12, fat: 18, calories: 320),
    ingredients: const [],
    instructions: const [],
    tags: const ['Quick', 'Vegetarian'],
    healthTags: const ['High Protein'],
    allergens: const [Allergen.dairy],
    isStaple: false,
  ),
  Dish(
    id: 'starter-veg-oats-upma',
    name: 'Oats Vegetable Upma',
    localName: 'Oats Upma',
    description: 'Fiber-rich oats upma with seasonal vegetables.',
    primaryIngredient: 'Oats',
    cuisine: 'South Indian',
    type: DishType.breakfast,
    image: 'https://picsum.photos/400/400?random=203',
    macros: Macros(protein: 11, carbs: 44, fat: 9, calories: 290),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegetarian', 'Fiber Rich'],
    healthTags: const ['Diabetic-Friendly'],
    allergens: const [Allergen.gluten],
    isStaple: false,
  ),
  Dish(
    id: 'starter-vegan-chana-salad',
    name: 'Chana Salad Bowl',
    localName: 'Chana Salad',
    description: 'Protein-packed chickpea salad with cucumber and lemon.',
    primaryIngredient: 'Chickpeas',
    cuisine: 'Indian',
    type: DishType.lunch,
    image: 'https://picsum.photos/400/400?random=204',
    macros: Macros(protein: 15, carbs: 36, fat: 8, calories: 280),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegan', 'No-Cook'],
    healthTags: const ['Heart-Friendly'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-vegan-tofu-stirfry',
    name: 'Tofu Veg Stir Fry',
    localName: 'Tofu Stir Fry',
    description: 'Light stir-fried tofu and vegetables with sesame and garlic.',
    primaryIngredient: 'Tofu',
    cuisine: 'Asian',
    type: DishType.dinner,
    image: 'https://picsum.photos/400/400?random=205',
    macros: Macros(protein: 20, carbs: 18, fat: 12, calories: 270),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegan', 'High Protein'],
    healthTags: const ['Low GI'],
    allergens: const [Allergen.soy],
    isStaple: false,
  ),
  Dish(
    id: 'starter-veg-rajma-masala',
    name: 'Rajma Masala',
    localName: 'Rajma Masala',
    description: 'Slow-cooked kidney beans in a tomato-onion gravy.',
    primaryIngredient: 'Rajma',
    cuisine: 'North Indian',
    type: DishType.lunch,
    image: 'https://picsum.photos/400/400?random=209',
    macros: Macros(protein: 17, carbs: 40, fat: 9, calories: 310),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegetarian', 'Comfort'],
    healthTags: const ['Heart-Friendly'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-veg-palak-paneer',
    name: 'Palak Paneer',
    localName: 'Palak Paneer',
    description: 'Paneer cubes simmered in a smooth spinach gravy.',
    primaryIngredient: 'Paneer',
    cuisine: 'North Indian',
    type: DishType.dinner,
    image: 'https://picsum.photos/400/400?random=210',
    macros: Macros(protein: 22, carbs: 14, fat: 17, calories: 300),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegetarian', 'Classic'],
    healthTags: const ['Iron Rich'],
    allergens: const [Allergen.dairy],
    isStaple: false,
  ),
  Dish(
    id: 'starter-vegan-chole-masala',
    name: 'Chole Masala',
    localName: 'Chole Masala',
    description: 'Punjabi-style chickpeas cooked with mild aromatic spices.',
    primaryIngredient: 'Chickpeas',
    cuisine: 'North Indian',
    type: DishType.lunch,
    image: 'https://picsum.photos/400/400?random=211',
    macros: Macros(protein: 16, carbs: 38, fat: 8, calories: 295),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegan', 'Comfort'],
    healthTags: const ['Fiber Rich'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-vegan-lauki-chana-dal',
    name: 'Lauki Chana Dal',
    localName: 'Lauki Chana Dal',
    description: 'Bottle gourd and Bengal gram simmered into a light curry.',
    primaryIngredient: 'Chana Dal',
    cuisine: 'North Indian',
    type: DishType.dinner,
    image: 'https://picsum.photos/400/400?random=212',
    macros: Macros(protein: 13, carbs: 28, fat: 7, calories: 240),
    ingredients: const [],
    instructions: const [],
    tags: const ['Vegan', 'Gentle'],
    healthTags: const ['Low GI'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-nonveg-chicken-soup',
    name: 'Lemon Chicken Soup',
    localName: 'Chicken Soup',
    description: 'Light chicken broth with herbs and lemon.',
    primaryIngredient: 'Chicken',
    cuisine: 'Indian',
    type: DishType.dinner,
    image: 'https://picsum.photos/400/400?random=206',
    macros: Macros(protein: 28, carbs: 8, fat: 10, calories: 260),
    ingredients: const [],
    instructions: const [],
    tags: const ['Non-Veg', 'Comfort'],
    healthTags: const ['High Protein'],
    allergens: const [],
    isStaple: false,
  ),
  Dish(
    id: 'starter-nonveg-egg-bhurji',
    name: 'Egg Bhurji',
    localName: 'Anda Bhurji',
    description: 'Scrambled eggs with onions, tomato and turmeric.',
    primaryIngredient: 'Eggs',
    cuisine: 'Indian',
    type: DishType.breakfast,
    image: 'https://picsum.photos/400/400?random=207',
    macros: Macros(protein: 21, carbs: 6, fat: 16, calories: 250),
    ingredients: const [],
    instructions: const [],
    tags: const ['Non-Veg', 'Quick'],
    healthTags: const ['High Protein'],
    allergens: const [Allergen.eggs],
    isStaple: false,
  ),
  Dish(
    id: 'starter-nonveg-fish-curry',
    name: 'Light Fish Curry',
    localName: 'Machli Curry',
    description: 'Mild fish curry with tomato and coconut.',
    primaryIngredient: 'Fish',
    cuisine: 'Coastal Indian',
    type: DishType.lunch,
    image: 'https://picsum.photos/400/400?random=208',
    macros: Macros(protein: 26, carbs: 12, fat: 13, calories: 300),
    ingredients: const [],
    instructions: const [],
    tags: const ['Non-Veg', 'Balanced'],
    healthTags: const ['Heart-Friendly'],
    allergens: const [Allergen.shellfish],
    isStaple: false,
  ),
];

bool _isNonVegDish(Dish dish) {
  final tags = dish.tags.map((tag) => tag.toLowerCase());
  return tags.contains('non-veg') || tags.contains('non-vegetarian');
}

List<Dish> prioritizeDishesForProfile(
  List<Dish> dishes,
  UserProfile profile, {
  int? limit,
  RecommendationSource source = RecommendationSource.unknown,
}) {
  if (dishes.isEmpty) return const <Dish>[];

  final ranked = RecommendationEngine.rankDishesForProfile(
    _dedupeDishes(dishes),
    profile,
    strictMedical: profile.strictMedical ?? false,
    candidateSource: source,
  );
  if (ranked.isEmpty) return const <Dish>[];
  return ranked.take(limit ?? ranked.length).toList(growable: false);
}

List<Dish> buildStarterFallbackDishes(UserProfile profile, int count) {
  final preference = profile.dietaryPreference.trim().toLowerCase();
  final isVegan = preference == 'vegan';
  final isVegetarian = preference == 'vegetarian' || isVegan;
  final isNonVegetarian =
      preference == 'non-vegetarian' ||
      preference == 'non vegetarian' ||
      preference == 'nonveg';

  final filtered = _starterDishes.where((dish) {
    if (dish.allergens.any(profile.allergens.contains)) {
      return false;
    }

    final nonVegDish = _isNonVegDish(dish);
    if (isVegetarian && nonVegDish) {
      return false;
    }
    if (isVegan &&
        (dish.allergens.contains(Allergen.dairy) ||
            dish.allergens.contains(Allergen.eggs))) {
      return false;
    }
    if (isNonVegetarian && !nonVegDish) {
      return false;
    }
    return true;
  }).toList();

  if (filtered.isEmpty) {
    return const <Dish>[];
  }
  final takeCount = count.clamp(1, filtered.length).toInt();
  final ranked = prioritizeDishesForProfile(
    filtered,
    profile,
    limit: takeCount,
    source: RecommendationSource.starter,
  );
  final now = DateTime.now().millisecondsSinceEpoch;
  return ranked
      .toList(growable: false)
      .asMap()
      .entries
      .map(
        (entry) =>
            entry.value.copyWith(id: '${entry.value.id}-$now-${entry.key}'),
      )
      .toList(growable: false);
}

List<Dish> _dedupeDishes(List<Dish> dishes) {
  final unique = <Dish>[];
  final seen = <String>{};
  for (final dish in dishes) {
    final key = _dishKey(dish);
    if (key.isEmpty || !seen.add(key)) continue;
    unique.add(dish);
  }
  return unique;
}

String _dishKey(Dish dish) {
  final local = dish.localName.trim().toLowerCase();
  if (local.isNotEmpty) return local;
  return dish.name.trim().toLowerCase();
}



