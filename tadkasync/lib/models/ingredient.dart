import 'package:json_annotation/json_annotation.dart';
import 'enums.dart';

part 'ingredient.g.dart';

@JsonSerializable()
class Ingredient {
  final String name;
  final String quantity;
  final IngredientCategory category;

  Ingredient({
    required this.name,
    required this.quantity,
    required this.category,
  });

  factory Ingredient.fromJson(Map<String, dynamic> json) =>
      _$IngredientFromJson(json);
  Map<String, dynamic> toJson() => _$IngredientToJson(this);
}
