import 'package:json_annotation/json_annotation.dart';

part 'macros.g.dart';

@JsonSerializable()
class Macros {
  final double protein;
  final double carbs;
  final double fat;
  final double calories;

  Macros({
    required this.protein,
    required this.carbs,
    required this.fat,
    required this.calories,
  });

  factory Macros.fromJson(Map<String, dynamic> json) => _$MacrosFromJson(json);
  Map<String, dynamic> toJson() => _$MacrosToJson(this);
}
