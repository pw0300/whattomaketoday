import 'package:json_annotation/json_annotation.dart';

part 'biometrics.g.dart';

@JsonSerializable()
class Biometrics {
  final int age;
  final String gender; // 'Male' | 'Female' | 'Other'
  final double weight;
  final double height;
  final String activityLevel; // 'Sedentary' | 'Light' | 'Moderate' | 'Active'
  final String goal; // 'Lose' | 'Maintain' | 'Gain'

  Biometrics({
    required this.age,
    required this.gender,
    required this.weight,
    required this.height,
    required this.activityLevel,
    required this.goal,
  });

  factory Biometrics.fromJson(Map<String, dynamic> json) =>
      _$BiometricsFromJson(json);
  Map<String, dynamic> toJson() => _$BiometricsToJson(this);
}
