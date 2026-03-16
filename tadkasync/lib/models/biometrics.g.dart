// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'biometrics.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

Biometrics _$BiometricsFromJson(Map<String, dynamic> json) => Biometrics(
  age: (json['age'] as num).toInt(),
  gender: json['gender'] as String,
  weight: (json['weight'] as num).toDouble(),
  height: (json['height'] as num).toDouble(),
  activityLevel: json['activityLevel'] as String,
  goal: json['goal'] as String,
);

Map<String, dynamic> _$BiometricsToJson(Biometrics instance) =>
    <String, dynamic>{
      'age': instance.age,
      'gender': instance.gender,
      'weight': instance.weight,
      'height': instance.height,
      'activityLevel': instance.activityLevel,
      'goal': instance.goal,
    };
