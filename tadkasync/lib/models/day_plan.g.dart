// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'day_plan.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

DayPlan _$DayPlanFromJson(Map<String, dynamic> json) => DayPlan(
  day: json['day'] as String,
  lunch: json['lunch'] == null
      ? null
      : Dish.fromJson(json['lunch'] as Map<String, dynamic>),
  dinner: json['dinner'] == null
      ? null
      : Dish.fromJson(json['dinner'] as Map<String, dynamic>),
  isLocked: json['isLocked'] as bool?,
);

Map<String, dynamic> _$DayPlanToJson(DayPlan instance) => <String, dynamic>{
  'day': instance.day,
  'lunch': instance.lunch,
  'dinner': instance.dinner,
  'isLocked': instance.isLocked,
};
