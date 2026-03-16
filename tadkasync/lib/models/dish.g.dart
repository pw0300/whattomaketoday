// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'dish.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

Dish _$DishFromJson(Map<String, dynamic> json) => Dish(
  id: json['id'] as String,
  name: json['name'] as String,
  localName: json['localName'] as String,
  description: json['description'] as String,
  primaryIngredient: json['primaryIngredient'] as String?,
  cuisine: json['cuisine'] as String,
  type: $enumDecode(_$DishTypeEnumMap, json['type']),
  image: json['image'] as String,
  macros: Macros.fromJson(json['macros'] as Map<String, dynamic>),
  ingredients: (json['ingredients'] as List<dynamic>)
      .map((e) => Ingredient.fromJson(e as Map<String, dynamic>))
      .toList(),
  instructions: (json['instructions'] as List<dynamic>)
      .map((e) => e as String)
      .toList(),
  tags: (json['tags'] as List<dynamic>).map((e) => e as String).toList(),
  healthTags: (json['healthTags'] as List<dynamic>?)
      ?.map((e) => e as String)
      .toList(),
  chefAdvice: json['chefAdvice'] as String?,
  allergens: (json['allergens'] as List<dynamic>)
      .map((e) => $enumDecode(_$AllergenEnumMap, e))
      .toList(),
  lastEaten: (json['lastEaten'] as num?)?.toInt(),
  isStaple: json['isStaple'] as bool?,
  userNotes: json['userNotes'] as String?,
  servings: (json['servings'] as num?)?.toInt(),
  prepTime: (json['prepTime'] as num?)?.toInt(),
  matchScore: (json['matchScore'] as num?)?.toDouble(),
  generatedAt: (json['generatedAt'] as num?)?.toInt(),
  flavorProfile: json['flavorProfile'] as String?,
  textureProfile: json['textureProfile'] as String?,
  glycemicIndex: json['glycemicIndex'] as String?,
);

Map<String, dynamic> _$DishToJson(Dish instance) => <String, dynamic>{
  'id': instance.id,
  'name': instance.name,
  'localName': instance.localName,
  'description': instance.description,
  'primaryIngredient': instance.primaryIngredient,
  'cuisine': instance.cuisine,
  'type': _$DishTypeEnumMap[instance.type]!,
  'image': instance.image,
  'macros': instance.macros,
  'ingredients': instance.ingredients,
  'instructions': instance.instructions,
  'tags': instance.tags,
  'healthTags': instance.healthTags,
  'chefAdvice': instance.chefAdvice,
  'allergens': instance.allergens.map((e) => _$AllergenEnumMap[e]!).toList(),
  'lastEaten': instance.lastEaten,
  'isStaple': instance.isStaple,
  'userNotes': instance.userNotes,
  'servings': instance.servings,
  'prepTime': instance.prepTime,
  'matchScore': instance.matchScore,
  'generatedAt': instance.generatedAt,
  'flavorProfile': instance.flavorProfile,
  'textureProfile': instance.textureProfile,
  'glycemicIndex': instance.glycemicIndex,
};

const _$DishTypeEnumMap = {
  DishType.breakfast: 'Breakfast',
  DishType.lunch: 'Lunch',
  DishType.dinner: 'Dinner',
  DishType.snack: 'Snack',
};

const _$AllergenEnumMap = {
  Allergen.gluten: 'Gluten',
  Allergen.dairy: 'Dairy',
  Allergen.nuts: 'Nuts',
  Allergen.shellfish: 'Shellfish',
  Allergen.eggs: 'Eggs',
  Allergen.soy: 'Soy',
};