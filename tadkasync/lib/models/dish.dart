import 'package:json_annotation/json_annotation.dart';
import 'enums.dart';
import 'ingredient.dart';
import 'macros.dart';

part 'dish.g.dart';

@JsonSerializable()
class Dish {
  final String id;
  final String name;
  final String localName;
  final String description;
  final String? primaryIngredient;
  final String cuisine;
  final DishType type;
  final String image;
  final Macros macros;
  final List<Ingredient> ingredients;
  final List<String> instructions;
  final List<String> tags;
  final List<String>? healthTags;
  final String? chefAdvice;
  final List<Allergen> allergens;
  final int? lastEaten;
  final bool? isStaple;
  final String? userNotes;
  final int? servings;
  final int? prepTime;
  final double? matchScore;
  final int? generatedAt;
  final String? flavorProfile;
  final String? textureProfile;
  final String? glycemicIndex;

  Dish({
    required this.id,
    required this.name,
    required this.localName,
    required this.description,
    this.primaryIngredient,
    required this.cuisine,
    required this.type,
    required this.image,
    required this.macros,
    required this.ingredients,
    required this.instructions,
    required this.tags,
    this.healthTags,
    this.chefAdvice,
    required this.allergens,
    this.lastEaten,
    this.isStaple,
    this.userNotes,
    this.servings,
    this.prepTime,
    this.matchScore,
    this.generatedAt,
    this.flavorProfile,
    this.textureProfile,
    this.glycemicIndex,
  });

  bool get hasPlaceholderImage {
    final normalized = image.trim().toLowerCase();
    return normalized.isEmpty ||
        normalized.contains('picsum.photos') ||
        normalized.contains('placehold.co') ||
        normalized.contains('via.placeholder.com');
  }

  factory Dish.fromJson(Map<String, dynamic> json) => _$DishFromJson(json);
  Map<String, dynamic> toJson() => _$DishToJson(this);

  Dish copyWith({
    String? id,
    String? name,
    String? localName,
    String? description,
    String? primaryIngredient,
    String? cuisine,
    DishType? type,
    String? image,
    Macros? macros,
    List<Ingredient>? ingredients,
    List<String>? instructions,
    List<String>? tags,
    List<String>? healthTags,
    String? chefAdvice,
    List<Allergen>? allergens,
    int? lastEaten,
    bool? isStaple,
    String? userNotes,
    int? servings,
    int? prepTime,
    double? matchScore,
    int? generatedAt,
    String? flavorProfile,
    String? textureProfile,
    String? glycemicIndex,
  }) {
    return Dish(
      id: id ?? this.id,
      name: name ?? this.name,
      localName: localName ?? this.localName,
      description: description ?? this.description,
      primaryIngredient: primaryIngredient ?? this.primaryIngredient,
      cuisine: cuisine ?? this.cuisine,
      type: type ?? this.type,
      image: image ?? this.image,
      macros: macros ?? this.macros,
      ingredients: ingredients ?? this.ingredients,
      instructions: instructions ?? this.instructions,
      tags: tags ?? this.tags,
      healthTags: healthTags ?? this.healthTags,
      chefAdvice: chefAdvice ?? this.chefAdvice,
      allergens: allergens ?? this.allergens,
      lastEaten: lastEaten ?? this.lastEaten,
      isStaple: isStaple ?? this.isStaple,
      userNotes: userNotes ?? this.userNotes,
      servings: servings ?? this.servings,
      prepTime: prepTime ?? this.prepTime,
      matchScore: matchScore ?? this.matchScore,
      generatedAt: generatedAt ?? this.generatedAt,
      flavorProfile: flavorProfile ?? this.flavorProfile,
      textureProfile: textureProfile ?? this.textureProfile,
      glycemicIndex: glycemicIndex ?? this.glycemicIndex,
    );
  }
}