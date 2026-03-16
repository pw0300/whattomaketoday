import 'package:json_annotation/json_annotation.dart';

enum Allergen {
  @JsonValue('Gluten')
  gluten,
  @JsonValue('Dairy')
  dairy,
  @JsonValue('Nuts')
  nuts,
  @JsonValue('Shellfish')
  shellfish,
  @JsonValue('Eggs')
  eggs,
  @JsonValue('Soy')
  soy,
}

enum HealthCondition {
  @JsonValue('None')
  none,
  @JsonValue('Diabetes')
  diabetes,
  @JsonValue('Hypertension')
  hypertension,
  @JsonValue('PCOS')
  pcos,
}

enum IngredientCategory {
  @JsonValue('Produce')
  produce,
  @JsonValue('Protein')
  protein,
  @JsonValue('Dairy')
  dairy,
  @JsonValue('Pantry')
  pantry,
  @JsonValue('Spices')
  spices,
}

enum DishType {
  @JsonValue('Breakfast')
  breakfast,
  @JsonValue('Lunch')
  lunch,
  @JsonValue('Dinner')
  dinner,
  @JsonValue('Snack')
  snack,
}

enum SwipeDirection {
  @JsonValue('Left')
  left,
  @JsonValue('Right')
  right,
  @JsonValue('Up')
  up,
}

enum AppView {
  @JsonValue('Onboarding')
  onboarding,
  @JsonValue('Swipe')
  swipe,
  @JsonValue('Planner')
  planner,
  @JsonValue('Shopping')
  shopping,
  @JsonValue('Pantry')
  pantry,
  @JsonValue('Profile')
  profile,
  @JsonValue('Intro')
  intro,
  @JsonValue('Curating')
  curating,
  @JsonValue('Journal')
  journal,
}

enum VibeMode {
  @JsonValue('Strict')
  strict,
  @JsonValue('Comfort')
  comfort,
  @JsonValue('Explorer')
  explorer,
  @JsonValue('Surprise')
  surprise,
}

enum ImageSize {
  @JsonValue('1K')
  k1, // 1K
  @JsonValue('2K')
  k2, // 2K
  @JsonValue('4K')
  k4, // 4K
}
