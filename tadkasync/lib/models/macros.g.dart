// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'macros.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

Macros _$MacrosFromJson(Map<String, dynamic> json) => Macros(
  protein: (json['protein'] as num).toDouble(),
  carbs: (json['carbs'] as num).toDouble(),
  fat: (json['fat'] as num).toDouble(),
  calories: (json['calories'] as num).toDouble(),
);

Map<String, dynamic> _$MacrosToJson(Macros instance) => <String, dynamic>{
  'protein': instance.protein,
  'carbs': instance.carbs,
  'fat': instance.fat,
  'calories': instance.calories,
};
