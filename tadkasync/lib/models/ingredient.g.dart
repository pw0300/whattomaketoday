// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'ingredient.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

Ingredient _$IngredientFromJson(Map<String, dynamic> json) => Ingredient(
  name: json['name'] as String,
  quantity: json['quantity'] as String,
  category: $enumDecode(_$IngredientCategoryEnumMap, json['category']),
);

Map<String, dynamic> _$IngredientToJson(Ingredient instance) =>
    <String, dynamic>{
      'name': instance.name,
      'quantity': instance.quantity,
      'category': _$IngredientCategoryEnumMap[instance.category]!,
    };

const _$IngredientCategoryEnumMap = {
  IngredientCategory.produce: 'Produce',
  IngredientCategory.protein: 'Protein',
  IngredientCategory.dairy: 'Dairy',
  IngredientCategory.pantry: 'Pantry',
  IngredientCategory.spices: 'Spices',
};
