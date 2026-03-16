import 'package:json_annotation/json_annotation.dart';
import 'dish.dart';

part 'day_plan.g.dart';

@JsonSerializable()
class DayPlan {
  final String day;
  final Dish? lunch;
  final Dish? dinner;
  final bool? isLocked;

  DayPlan({required this.day, this.lunch, this.dinner, this.isLocked});

  factory DayPlan.fromJson(Map<String, dynamic> json) =>
      _$DayPlanFromJson(json);
  Map<String, dynamic> toJson() => _$DayPlanToJson(this);
}
