import 'dish.dart';

class SavedRecipe {
  final String id;
  final String title;
  final String sourceType;
  final String? sourceUrl;
  final String? notes;
  final int createdAt;
  final int updatedAt;
  final String parseStatus;
  final Dish? parsedDish;
  final String? parseError;

  const SavedRecipe({
    required this.id,
    required this.title,
    required this.sourceType,
    this.sourceUrl,
    this.notes,
    required this.createdAt,
    required this.updatedAt,
    required this.parseStatus,
    this.parsedDish,
    this.parseError,
  });

  SavedRecipe copyWith({
    String? id,
    String? title,
    String? sourceType,
    String? sourceUrl,
    String? notes,
    int? createdAt,
    int? updatedAt,
    String? parseStatus,
    Dish? parsedDish,
    bool clearParsedDish = false,
    String? parseError,
    bool clearParseError = false,
  }) {
    return SavedRecipe(
      id: id ?? this.id,
      title: title ?? this.title,
      sourceType: sourceType ?? this.sourceType,
      sourceUrl: sourceUrl ?? this.sourceUrl,
      notes: notes ?? this.notes,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      parseStatus: parseStatus ?? this.parseStatus,
      parsedDish: clearParsedDish ? null : (parsedDish ?? this.parsedDish),
      parseError: clearParseError ? null : (parseError ?? this.parseError),
    );
  }

  factory SavedRecipe.fromJson(Map<String, dynamic> json) {
    return SavedRecipe(
      id: json['id'] as String,
      title: json['title'] as String? ?? 'Saved recipe',
      sourceType: json['sourceType'] as String? ?? 'manual',
      sourceUrl: json['sourceUrl'] as String?,
      notes: json['notes'] as String?,
      createdAt: (json['createdAt'] as num?)?.toInt() ?? 0,
      updatedAt: (json['updatedAt'] as num?)?.toInt() ?? 0,
      parseStatus: json['parseStatus'] as String? ?? 'draft',
      parsedDish: json['parsedDish'] is Map<String, dynamic>
          ? Dish.fromJson(json['parsedDish'] as Map<String, dynamic>)
          : null,
      parseError: json['parseError'] as String?,
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
    'id': id,
    'title': title,
    'sourceType': sourceType,
    'sourceUrl': sourceUrl,
    'notes': notes,
    'createdAt': createdAt,
    'updatedAt': updatedAt,
    'parseStatus': parseStatus,
    'parsedDish': parsedDish?.toJson(),
    'parseError': parseError,
  };
}
